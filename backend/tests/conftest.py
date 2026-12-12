import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from app.main import app
from app.core.database import Base, get_db
from app.core.security import create_access_token
from app.models.user import User
from app.models.session import Session as CandidateSession

SQLALCHEMY_DATABASE_URL = "sqlite:///./test_prep_pilot.db"

engine = create_engine(SQLALCHEMY_DATABASE_URL, connect_args={"check_same_thread": False})
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

@pytest.fixture(scope="session", autouse=True)
def setup_test_db():
    Base.metadata.create_all(bind=engine)
    yield
    Base.metadata.drop_all(bind=engine)

@pytest.fixture
def db_session():
    connection = engine.connect()
    transaction = connection.begin()
    session = TestingSessionLocal(bind=connection)

    yield session

    session.close()
    transaction.rollback()
    connection.close()

@pytest.fixture
def client(db_session):
    def override_get_db():
        try:
            yield db_session
        finally:
            pass

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        def use_session(session_id: int = 1):
            """Act as the user who owns candidate session `session_id` (creating user+session if needed)."""
            user = db_session.query(User).filter(User.email == f"user{session_id}@test.local").first()
            if not user:
                user = User(email=f"user{session_id}@test.local", hashed_password="x", full_name=f"User {session_id}")
                db_session.add(user)
                db_session.commit()
                db_session.add(CandidateSession(id=session_id, user_id=user.id, session_token=f"test-session-{session_id}"))
                db_session.commit()
            test_client.headers["Authorization"] = f"Bearer {create_access_token(user.id)}"
            return user

        test_client.use_session = use_session
        use_session(1)  # default: logged in as the owner of session 1
        yield test_client
    app.dependency_overrides.clear()
