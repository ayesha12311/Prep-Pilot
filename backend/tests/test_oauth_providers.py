"""
OAuth Tests — GitHub and Microsoft login.
GitHub/Microsoft are never contacted: their responses are mocked.
"""

from urllib.parse import parse_qs, urlparse

import pytest
from authlib.integrations.starlette_client import OAuthError
from jose import jwt

import app.api.v1.oauth as oauth_routes
from app.core.config import settings
from app.core.oauth import oauth
from app.models.session import Session as CandidateSession
from app.models.user import User

MS_CONSUMER_TENANT = oauth_routes.MICROSOFT_CONSUMER_TENANT
MS_WORK_TENANT = "11111111-2222-3333-4444-555555555555"


class FakeResponse:
    def __init__(self, data, status_code=200):
        self._data = data
        self.status_code = status_code

    def json(self):
        return self._data

    def raise_for_status(self):
        if self.status_code >= 400:
            raise RuntimeError(f"HTTP {self.status_code}")


def _mock_github(monkeypatch, profile, emails, emails_status=200):
    async def fake_token(request, **kwargs):
        return {"access_token": "fake-gh-token", "token_type": "bearer"}

    async def fake_get(url, **kwargs):
        if url == "user":
            return FakeResponse(profile)
        if url == "user/emails":
            return FakeResponse(emails, emails_status)
        raise AssertionError(url)

    monkeypatch.setattr(oauth.github, "authorize_access_token", fake_token)
    monkeypatch.setattr(oauth.github, "get", fake_get)


def _mock_microsoft(monkeypatch, userinfo):
    async def fake_token(request, **kwargs):
        # the route must ask authlib to validate the per-tenant issuer
        assert kwargs["claims_options"]["iss"]["validate"] is oauth_routes._microsoft_issuer_ok
        return {"access_token": "fake-ms-token", "id_token": "x", "userinfo": userinfo}

    monkeypatch.setattr(oauth.microsoft, "authorize_access_token", fake_token)


def _callback(client, provider):
    res = client.get(f"/api/v1/auth/{provider}/callback?code=abc&state=xyz", follow_redirects=False)
    assert res.status_code in (302, 307)
    location = res.headers["location"]
    assert location.startswith(f"{settings.FRONTEND_URL}/auth/callback?")
    return {k: v[0] for k, v in parse_qs(urlparse(location).query).items()}


def _exchange(client, code):
    res = client.post("/api/v1/auth/oauth/exchange", json={"code": code})
    assert res.status_code == 200
    return res.json()


# ---------------- configuration / routes ----------------

def test_github_and_microsoft_routes_are_registered(client):
    paths = set(client.get("/api/v1/openapi.json").json()["paths"])
    for path in [
        "/api/v1/auth/github/login",
        "/api/v1/auth/github/callback",
        "/api/v1/auth/microsoft/login",
        "/api/v1/auth/microsoft/callback",
    ]:
        assert path in paths, path


@pytest.mark.parametrize("provider, prefix", [("github", "GITHUB"), ("microsoft", "MICROSOFT")])
def test_login_without_credentials_returns_503(client, monkeypatch, provider, prefix):
    monkeypatch.setattr(settings, f"{prefix}_CLIENT_ID", "")
    monkeypatch.setattr(settings, f"{prefix}_CLIENT_SECRET", "")
    res = client.get(f"/api/v1/auth/{provider}/login", follow_redirects=False)
    assert res.status_code == 503


def test_github_login_redirects_to_github(client, monkeypatch):
    monkeypatch.setattr(settings, "GITHUB_CLIENT_ID", "test-gh-id")
    monkeypatch.setattr(settings, "GITHUB_CLIENT_SECRET", "test-gh-secret")
    monkeypatch.setattr(oauth.github, "client_id", "test-gh-id")

    res = client.get("/api/v1/auth/github/login", follow_redirects=False)
    assert res.status_code in (302, 307)
    url = urlparse(res.headers["location"])
    query = parse_qs(url.query)
    assert f"{url.scheme}://{url.netloc}{url.path}" == "https://github.com/login/oauth/authorize"
    assert query["client_id"] == ["test-gh-id"]
    assert query["redirect_uri"] == [settings.GITHUB_REDIRECT_URI]
    assert "user:email" in query["scope"][0]
    assert query["state"][0]
    assert "test-gh-secret" not in res.headers["location"]


def test_microsoft_login_redirects_to_microsoft(client, monkeypatch):
    monkeypatch.setattr(settings, "MICROSOFT_CLIENT_ID", "test-ms-id")
    monkeypatch.setattr(settings, "MICROSOFT_CLIENT_SECRET", "test-ms-secret")
    monkeypatch.setattr(oauth.microsoft, "client_id", "test-ms-id")

    async def fake_metadata(*args, **kwargs):
        return {
            "issuer": "https://login.microsoftonline.com/{tenantid}/v2.0",
            "authorization_endpoint": "https://login.microsoftonline.com/common/oauth2/v2.0/authorize",
            "token_endpoint": "https://login.microsoftonline.com/common/oauth2/v2.0/token",
        }

    monkeypatch.setattr(oauth.microsoft, "load_server_metadata", fake_metadata)

    res = client.get("/api/v1/auth/microsoft/login", follow_redirects=False)
    assert res.status_code in (302, 307)
    url = urlparse(res.headers["location"])
    query = parse_qs(url.query)
    assert url.netloc == "login.microsoftonline.com"
    assert query["client_id"] == ["test-ms-id"]
    assert query["redirect_uri"] == [settings.MICROSOFT_REDIRECT_URI]
    assert "openid" in query["scope"][0] and "email" in query["scope"][0]
    assert query["prompt"] == ["select_account"]
    assert query["nonce"][0] and query["state"][0]
    assert "test-ms-secret" not in res.headers["location"]


# ---------------- GitHub callback ----------------

def test_github_callback_creates_new_user_and_returns_jwt(client, db_session, monkeypatch):
    _mock_github(
        monkeypatch,
        profile={"login": "octo", "name": "Octo Cat", "email": None},  # private email
        emails=[
            {"email": "old@example.com", "verified": True, "primary": False},
            {"email": "Octo@Example.com", "verified": True, "primary": True},
        ],
    )
    params = _callback(client, "github")
    assert "error" not in params

    body = _exchange(client, params["code"])
    assert body["access_token"]
    assert body["token_type"] == "bearer"
    assert body["user"]["email"] == "octo@example.com"
    assert body["user"]["full_name"] == "Octo Cat"

    user = db_session.query(User).filter(User.email == "octo@example.com").one()
    assert db_session.query(CandidateSession).filter(
        CandidateSession.user_id == user.id, CandidateSession.status == "active"
    ).count() == 1

    # same app JWT as password/Google login: signed with SECRET_KEY, subject = user id
    claims = jwt.decode(body["access_token"], settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
    assert claims["sub"] == str(user.id)


def test_github_callback_uses_login_when_name_missing(client, monkeypatch):
    _mock_github(
        monkeypatch,
        profile={"login": "octo2", "name": None},
        emails=[{"email": "octo2@example.com", "verified": True, "primary": True}],
    )
    body = _exchange(client, _callback(client, "github")["code"])
    assert body["user"]["full_name"] == "octo2"


def test_github_callback_existing_user_is_reused_not_overwritten(client, db_session, monkeypatch):
    client.post(
        "/api/v1/auth/register",
        json={"email": "dev@example.com", "password": "mypassword1", "full_name": "Original Name"},
    )
    _mock_github(
        monkeypatch,
        profile={"login": "dev", "name": "GitHub Name"},
        emails=[{"email": "DEV@example.com", "verified": True, "primary": True}],
    )
    body = _exchange(client, _callback(client, "github")["code"])

    assert db_session.query(User).filter(User.email == "dev@example.com").count() == 1
    assert body["user"]["full_name"] == "Original Name"  # not overwritten
    # password login still works -> password was not touched
    res = client.post("/api/v1/auth/login", json={"email": "dev@example.com", "password": "mypassword1"})
    assert res.status_code == 200
    assert res.json()["user"]["id"] == body["user"]["id"]


def test_github_callback_ignores_unverified_emails(client, db_session, monkeypatch):
    _mock_github(
        monkeypatch,
        profile={"login": "sneaky", "name": "Sneaky", "email": "victim@example.com"},
        emails=[{"email": "victim@example.com", "verified": False, "primary": True}],
    )
    assert _callback(client, "github") == {"error": "github_email_missing"}
    assert db_session.query(User).filter(User.email == "victim@example.com").count() == 0


def test_github_callback_emails_api_failure(client, monkeypatch):
    _mock_github(monkeypatch, profile={"login": "x"}, emails={"message": "Not Found"}, emails_status=404)
    assert _callback(client, "github") == {"error": "github_failed"}


def test_github_callback_token_error(client, monkeypatch):
    async def failing_token(request, **kwargs):
        raise OAuthError(error="bad_verification_code")

    monkeypatch.setattr(oauth.github, "authorize_access_token", failing_token)
    assert _callback(client, "github") == {"error": "github_failed"}


@pytest.mark.parametrize("provider", ["github", "microsoft"])
def test_callback_cancelled_by_user(client, provider):
    res = client.get(f"/api/v1/auth/{provider}/callback?error=access_denied", follow_redirects=False)
    assert res.headers["location"] == f"{settings.FRONTEND_URL}/auth/callback?error=cancelled"


# ---------------- Microsoft callback ----------------

def test_microsoft_callback_personal_account_creates_user(client, db_session, monkeypatch):
    _mock_microsoft(monkeypatch, {
        "tid": MS_CONSUMER_TENANT,
        "email": "Person@Outlook.com",
        "preferred_username": "person@outlook.com",
        "name": "Personal User",
    })
    body = _exchange(client, _callback(client, "microsoft")["code"])
    assert body["access_token"]
    assert body["user"]["email"] == "person@outlook.com"
    assert body["user"]["full_name"] == "Personal User"
    assert db_session.query(User).filter(User.email == "person@outlook.com").count() == 1


def test_microsoft_callback_work_account_uses_sign_in_name_not_unverified_email(client, monkeypatch):
    _mock_microsoft(monkeypatch, {
        "tid": MS_WORK_TENANT,
        "email": "someone-else@example.com",  # editable, not domain-verified
        "preferred_username": "employee@contoso.com",
        "name": "Work User",
    })
    body = _exchange(client, _callback(client, "microsoft")["code"])
    assert body["user"]["email"] == "employee@contoso.com"


def test_microsoft_callback_missing_email_claim_falls_back_to_sign_in_name(client, monkeypatch):
    _mock_microsoft(monkeypatch, {
        "tid": MS_WORK_TENANT,
        "preferred_username": "Staff@Contoso.com",
        "name": "Staff",
    })
    body = _exchange(client, _callback(client, "microsoft")["code"])
    assert body["user"]["email"] == "staff@contoso.com"


def test_microsoft_callback_existing_user_is_reused(client, db_session, monkeypatch):
    client.post(
        "/api/v1/auth/register",
        json={"email": "employee2@contoso.com", "password": "mypassword1", "full_name": "Keep Me"},
    )
    _mock_microsoft(monkeypatch, {
        "tid": MS_WORK_TENANT,
        "email": "employee2@contoso.com",
        "xms_edov": True,
        "preferred_username": "employee2@contoso.com",
        "name": "Other Name",
    })
    body = _exchange(client, _callback(client, "microsoft")["code"])
    assert body["user"]["full_name"] == "Keep Me"
    assert db_session.query(User).filter(User.email == "employee2@contoso.com").count() == 1
    res = client.post("/api/v1/auth/login", json={"email": "employee2@contoso.com", "password": "mypassword1"})
    assert res.status_code == 200


def test_microsoft_callback_no_usable_email(client, monkeypatch):
    _mock_microsoft(monkeypatch, {
        "tid": MS_WORK_TENANT,
        "preferred_username": "guest_gmail.com#EXT#@contoso.onmicrosoft.com",
        "name": "Guest",
    })
    assert _callback(client, "microsoft") == {"error": "microsoft_email_missing"}


def test_microsoft_callback_token_error(client, monkeypatch):
    async def failing_token(request, **kwargs):
        raise OAuthError(error="invalid_grant")

    monkeypatch.setattr(oauth.microsoft, "authorize_access_token", failing_token)
    assert _callback(client, "microsoft") == {"error": "microsoft_failed"}


def test_microsoft_issuer_must_match_token_tenant():
    ok = oauth_routes._microsoft_issuer_ok
    assert ok({"tid": MS_WORK_TENANT}, f"https://login.microsoftonline.com/{MS_WORK_TENANT}/v2.0")
    assert not ok({"tid": MS_WORK_TENANT}, f"https://login.microsoftonline.com/{MS_CONSUMER_TENANT}/v2.0")
    assert not ok({}, "https://login.microsoftonline.com/{tenantid}/v2.0")
