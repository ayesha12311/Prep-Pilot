"""
Auth Tests — register, login, forgot/reset password and Google OAuth endpoints.
"""

from datetime import datetime, timedelta

import app.api.v1.auth as auth_module
from app.core.config import settings
from app.core.security import hash_reset_token
from app.models.password_reset_token import PasswordResetToken

RAW_TOKEN = "fixed-raw-reset-token"


def _register(client, email="auth@example.com", password="oldpass123"):
    return client.post(
        "/api/v1/auth/register",
        json={"email": email, "password": password, "full_name": "Auth Tester"},
    )


def _request_reset(client, monkeypatch, email="auth@example.com"):
    monkeypatch.setattr(auth_module, "generate_reset_token", lambda: RAW_TOKEN)
    sent = []
    monkeypatch.setattr(auth_module, "send_reset_email", lambda to, link: sent.append((to, link)))
    res = client.post("/api/v1/auth/forgot-password", json={"email": email})
    return res, sent


def test_register_and_login(client):
    res = _register(client)
    assert res.status_code == 200
    body = res.json()
    assert body["access_token"]
    assert body["user"]["email"] == "auth@example.com"

    assert _register(client).status_code == 400  # duplicate email

    res = client.post("/api/v1/auth/login", json={"email": "auth@example.com", "password": "oldpass123"})
    assert res.status_code == 200
    assert res.json()["access_token"]

    res = client.post("/api/v1/auth/login", json={"email": "auth@example.com", "password": "wrong-pass"})
    assert res.status_code == 401


def test_forgot_password_unknown_email_gives_generic_message(client, monkeypatch):
    res, sent = _request_reset(client, monkeypatch, email="nobody@example.com")
    assert res.status_code == 200
    assert "If that email is registered" in res.json()["message"]
    assert sent == []


def test_forgot_password_uses_configured_frontend_url_and_expiry(client, db_session, monkeypatch):
    _register(client)
    before = datetime.utcnow()
    res, sent = _request_reset(client, monkeypatch)
    assert res.status_code == 200

    assert sent == [("auth@example.com", f"{settings.FRONTEND_URL}/reset-password?token={RAW_TOKEN}")]

    row = db_session.query(PasswordResetToken).filter(
        PasswordResetToken.token_hash == hash_reset_token(RAW_TOKEN)
    ).one()
    expected = before + timedelta(minutes=settings.RESET_TOKEN_EXPIRE_MINUTES)
    assert abs((row.expires_at - expected).total_seconds()) < 60


def test_reset_password_flow_and_token_cannot_be_reused(client, monkeypatch):
    _register(client)
    _request_reset(client, monkeypatch)

    res = client.post("/api/v1/auth/reset-password", json={"token": RAW_TOKEN, "new_password": "newpass123"})
    assert res.status_code == 200

    assert client.post("/api/v1/auth/login", json={"email": "auth@example.com", "password": "oldpass123"}).status_code == 401
    assert client.post("/api/v1/auth/login", json={"email": "auth@example.com", "password": "newpass123"}).status_code == 200

    res = client.post("/api/v1/auth/reset-password", json={"token": RAW_TOKEN, "new_password": "another123"})
    assert res.status_code == 400


def test_reset_password_rejects_invalid_and_expired_tokens(client, db_session, monkeypatch):
    res = client.post("/api/v1/auth/reset-password", json={"token": "not-a-real-token", "new_password": "newpass123"})
    assert res.status_code == 400

    _register(client)
    _request_reset(client, monkeypatch)
    row = db_session.query(PasswordResetToken).filter(
        PasswordResetToken.token_hash == hash_reset_token(RAW_TOKEN)
    ).one()
    row.expires_at = datetime.utcnow() - timedelta(minutes=1)
    db_session.commit()

    res = client.post("/api/v1/auth/reset-password", json={"token": RAW_TOKEN, "new_password": "newpass123"})
    assert res.status_code == 400


def test_google_login_without_credentials_returns_503(client, monkeypatch):
    monkeypatch.setattr(settings, "GOOGLE_CLIENT_ID", "")
    monkeypatch.setattr(settings, "GOOGLE_CLIENT_SECRET", "")
    res = client.get("/api/v1/auth/google/login", follow_redirects=False)
    assert res.status_code == 503


def test_oauth_exchange_rejects_invalid_code(client):
    res = client.post("/api/v1/auth/oauth/exchange", json={"code": "garbage"})
    assert res.status_code == 400


def test_auth_and_develop_routes_are_all_registered(client):
    paths = set(client.get("/api/v1/openapi.json").json()["paths"])
    for path in [
        "/api/v1/auth/register",
        "/api/v1/auth/login",
        "/api/v1/auth/forgot-password",
        "/api/v1/auth/reset-password",
        "/api/v1/auth/google/login",
        "/api/v1/auth/google/callback",
        "/api/v1/auth/oauth/exchange",
        "/api/v1/profile/setup",
        "/api/v1/resume/status/{session_id}",
        "/api/v1/resume/analyze/{session_id}",
        "/api/v1/aptitude/questions",
        "/api/v1/aptitude/test/start",
        "/api/v1/aptitude/test/weighted/start",
        "/api/v1/aptitude/practice/start",
        "/api/v1/aptitude/practice/weak",
        "/api/v1/dashboard/{session_id}",
    ]:
        assert path in paths, path
