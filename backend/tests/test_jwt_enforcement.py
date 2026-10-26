"""JWT enforcement + per-user ownership tests."""
from datetime import datetime, timedelta

import pytest
from jose import jwt

from app.core.config import settings
from app.core.security import create_access_token
from app.models.aptitude_question import AptitudeQuestion
from app.models.aptitude_test_session import AptitudeTestSession
from app.models.user import User

API = "/api/v1"


def _register(client, email):
    """Register a user and return (auth headers, session_id, user_id)."""
    res = client.post(f"{API}/auth/register", json={"email": email, "password": "SecurePass123!", "full_name": "T"})
    assert res.status_code == 200
    data = res.json()
    return {"Authorization": f"Bearer {data['access_token']}"}, data["session_id"], data["user"]["id"]


@pytest.fixture
def anon(client):
    """The shared client with its default Authorization header removed."""
    client.headers.pop("Authorization", None)
    return client


@pytest.fixture
def two_users(anon):
    a = _register(anon, "alice@example.com")
    b = _register(anon, "bob@example.com")
    return a, b


# 1. No token -> 401
@pytest.mark.parametrize("method,path", [
    ("get", "/profile/1"),
    ("get", "/resume/report/1"),
    ("get", "/resume/status/1"),
    ("get", "/dashboard/1"),
    ("get", "/aptitude/report/1"),
    ("get", "/aptitude/questions"),
    ("get", "/aptitude/test/1"),
    ("get", "/aptitude/practice/analysis/1"),
    ("get", "/interview/report/1"),
    ("get", "/interview/slots"),
    ("get", "/auth/me"),
])
def test_protected_without_token_is_401(anon, method, path):
    res = getattr(anon, method)(f"{API}{path}")
    assert res.status_code == 401
    assert res.headers.get("www-authenticate") == "Bearer"


# 2. Malformed / expired token -> 401
def test_malformed_token_is_401(anon):
    res = anon.get(f"{API}/auth/me", headers={"Authorization": "Bearer not-a-jwt"})
    assert res.status_code == 401


def test_expired_token_is_401(anon):
    _, _, uid = _register(anon, "exp@example.com")
    token = create_access_token(uid, expires_delta=timedelta(seconds=-10))
    res = anon.get(f"{API}/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert res.status_code == 401


def test_token_with_bad_subject_is_401(anon):
    token = jwt.encode({"sub": "abc", "exp": datetime.utcnow() + timedelta(minutes=5)},
                       settings.SECRET_KEY, algorithm=settings.ALGORITHM)
    assert anon.get(f"{API}/auth/me", headers={"Authorization": f"Bearer {token}"}).status_code == 401


# 3. OAuth exchange code must not work as a Bearer token
def test_oauth_exchange_token_rejected_as_bearer(anon):
    _, _, uid = _register(anon, "oauth@example.com")
    code = jwt.encode({"sub": str(uid), "typ": "oauth_exchange", "exp": datetime.utcnow() + timedelta(seconds=60)},
                      settings.SECRET_KEY, algorithm=settings.ALGORITHM)
    assert anon.get(f"{API}/auth/me", headers={"Authorization": f"Bearer {code}"}).status_code == 401


def test_legacy_token_without_typ_still_accepted(anon):
    _, _, uid = _register(anon, "legacy@example.com")
    token = jwt.encode({"sub": str(uid), "exp": datetime.utcnow() + timedelta(minutes=5)},
                       settings.SECRET_KEY, algorithm=settings.ALGORITHM)
    assert anon.get(f"{API}/auth/me", headers={"Authorization": f"Bearer {token}"}).status_code == 200


# 4. Cross-user access to a candidate session -> 404
def test_user_b_cannot_read_user_a_session(anon, two_users):
    (ha, sid_a, _), (hb, sid_b, _) = two_users
    assert sid_a != sid_b
    for path in [f"/resume/report/{sid_a}", f"/resume/status/{sid_a}", f"/dashboard/{sid_a}",
                 f"/profile/{sid_a}", f"/aptitude/report/{sid_a}", f"/aptitude/history/{sid_a}",
                 f"/interview/report/{sid_a}", f"/aptitude/practice/analysis/{sid_a}",
                 f"/aptitude/practice/retry/{sid_a}"]:
        assert anon.get(f"{API}{path}", headers=hb).status_code == 404, path
    # Owner can read their own dashboard
    assert anon.get(f"{API}/dashboard/{sid_a}", headers=ha).status_code == 200


def test_user_b_cannot_write_to_user_a_session(anon, two_users):
    (_, sid_a, _), (hb, _, _) = two_users
    assert anon.post(f"{API}/resume/analyze/{sid_a}", headers=hb).status_code == 404
    assert anon.post(f"{API}/aptitude/submit/{sid_a}", headers=hb, json={"section_scores": {"quant": 50}}).status_code == 404
    assert anon.post(f"{API}/interview/submit/{sid_a}", headers=hb, json={}).status_code == 404
    # body-based session ids
    assert anon.post(f"{API}/aptitude/test/start", headers=hb, json={"session_id": sid_a}).status_code == 404
    assert anon.post(f"{API}/aptitude/practice/start", headers=hb,
                     json={"session_id": sid_a, "category": "Quantitative", "count": 1}).status_code == 404
    assert anon.post(f"{API}/aptitude/practice/answer", headers=hb,
                     json={"session_id": sid_a, "question_id": 1, "selected_answer": "A"}).status_code == 404


def test_nonexistent_session_is_404_and_never_created(anon, two_users, db_session):
    (ha, _, _), _ = two_users
    assert anon.post(f"{API}/aptitude/submit/9999", headers=ha, json={"section_scores": {"quant": 50}}).status_code == 404
    assert anon.post(f"{API}/resume/analyze/9999", headers=ha).status_code == 404
    from app.models.session import Session as CandidateSession
    assert db_session.query(CandidateSession).filter(CandidateSession.id == 9999).first() is None


def test_profile_setup_ignores_client_session_id(anon, two_users, db_session):
    (ha, sid_a, _), (hb, sid_b, _) = two_users
    # Bob tries to write into Alice's session by sending her id
    res = anon.post(f"{API}/profile/setup", headers=hb,
                    data={"target_role": "Dev", "job_description": "Python dev", "session_id": sid_a})
    assert res.status_code == 200
    assert res.json()["session_id"] == sid_b
    assert anon.get(f"{API}/profile/{sid_a}", headers=ha).status_code == 404  # Alice's profile untouched


# 5. Cross-user access to an aptitude test session -> 404
def test_user_b_cannot_touch_user_a_aptitude_test_session(anon, two_users, db_session):
    (ha, sid_a, _), (hb, _, _) = two_users
    q = AptitudeQuestion(question="1+1?", options=["1", "2", "3", "4"], correct_answer="2",
                         category="Quantitative", difficulty="Easy", role_tags=[])
    db_session.add(q)
    db_session.commit()
    ts = AptitudeTestSession(session_id=sid_a, question_ids=[q.id], user_answers={},
                             start_time=datetime.utcnow(), duration_seconds=600,
                             deadline=datetime.utcnow() + timedelta(minutes=10), status="in_progress")
    db_session.add(ts)
    db_session.commit()

    url = f"{API}/aptitude/test/{ts.id}"
    assert anon.get(url, headers=hb).status_code == 404
    assert anon.post(f"{url}/save-answer", headers=hb, json={str(q.id): "2"}).status_code == 404
    assert anon.post(f"{url}/submit", headers=hb, json={"answers": {str(q.id): "2"}}).status_code == 404
    # nonexistent id looks identical
    assert anon.get(f"{API}/aptitude/test/999999", headers=hb).status_code == 404
    # owner still works
    assert anon.get(url, headers=ha).status_code == 200


# 6. /auth/me
def test_me_returns_user_and_session_id(anon):
    h, sid, uid = _register(anon, "me@example.com")
    res = anon.get(f"{API}/auth/me", headers=h)
    assert res.status_code == 200
    body = res.json()
    assert body["session_id"] == sid
    assert body["user"]["id"] == uid and body["user"]["email"] == "me@example.com"


def test_login_returns_session_id(anon):
    _, sid, _ = _register(anon, "login@example.com")
    res = anon.post(f"{API}/auth/login", json={"email": "login@example.com", "password": "SecurePass123!"})
    assert res.status_code == 200 and res.json()["session_id"] == sid


def test_access_token_has_iat_and_typ(anon):
    h, _, _ = _register(anon, "claims@example.com")
    claims = jwt.get_unverified_claims(h["Authorization"].split()[1])
    assert claims["typ"] == "access" and isinstance(claims["iat"], int)


# 7. Password reset invalidates old tokens
def test_reset_password_invalidates_old_token(anon, db_session, monkeypatch):
    import time
    from app.core.security import generate_reset_token, hash_reset_token
    from app.models.password_reset_token import PasswordResetToken

    h, _, uid = _register(anon, "reset@example.com")
    assert anon.get(f"{API}/auth/me", headers=h).status_code == 200

    time.sleep(1.1)  # iat has 1-second resolution
    raw = generate_reset_token()
    db_session.add(PasswordResetToken(user_id=uid, token_hash=hash_reset_token(raw),
                                      expires_at=datetime.utcnow() + timedelta(minutes=30)))
    db_session.commit()
    res = anon.post(f"{API}/auth/reset-password", json={"token": raw, "new_password": "BrandNewPass123!"})
    assert res.status_code == 200

    old = anon.get(f"{API}/auth/me", headers=h)
    assert old.status_code == 401 and "Password was changed" in old.json()["detail"]

    login = anon.post(f"{API}/auth/login", json={"email": "reset@example.com", "password": "BrandNewPass123!"})
    assert login.status_code == 200
    fresh = {"Authorization": f"Bearer {login.json()['access_token']}"}
    assert anon.get(f"{API}/auth/me", headers=fresh).status_code == 200


# 8. Public endpoints stay public
def test_public_endpoints_work_without_token(anon):
    assert anon.get(f"{API}/health").status_code == 200
    assert anon.get("/").status_code == 200
    h, _, _ = _register(anon, "public@example.com")  # register is public
    assert anon.post(f"{API}/auth/login", json={"email": "public@example.com", "password": "SecurePass123!"}).status_code == 200
    assert anon.post(f"{API}/auth/forgot-password", json={"email": "nobody@example.com"}).status_code == 200
    # OAuth login routes must not demand a token (503 = provider not configured, 307 = redirect; never 401)
    for provider in ("google", "github", "microsoft"):
        res = anon.get(f"{API}/auth/{provider}/login", follow_redirects=False)
        assert res.status_code != 401, provider
    assert anon.post(f"{API}/auth/oauth/exchange", json={"code": "bad"}).status_code == 400
