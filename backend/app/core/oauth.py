from authlib.integrations.starlette_client import OAuth
from app.core.config import settings

# One shared OAuth object for the whole app (Google, GitHub, Microsoft).
oauth = OAuth()

oauth.register(
    name="google",
    client_id=settings.GOOGLE_CLIENT_ID,
    client_secret=settings.GOOGLE_CLIENT_SECRET,
    # Google publishes all its login URLs at this address - authlib reads them automatically
    server_metadata_url="https://accounts.google.com/.well-known/openid-configuration",
    # What we ask Google for: identity, email address, name
    client_kwargs={"scope": "openid email profile"},
)

# GitHub is plain OAuth2 (no OpenID Connect), so the URLs are listed by hand.
# "user:email" lets us read the user's verified email addresses, even private ones.
oauth.register(
    name="github",
    client_id=settings.GITHUB_CLIENT_ID,
    client_secret=settings.GITHUB_CLIENT_SECRET,
    authorize_url="https://github.com/login/oauth/authorize",
    access_token_url="https://github.com/login/oauth/access_token",
    api_base_url="https://api.github.com/",
    client_kwargs={"scope": "read:user user:email"},
)

# Microsoft is OpenID Connect, like Google.
oauth.register(
    name="microsoft",
    client_id=settings.MICROSOFT_CLIENT_ID,
    client_secret=settings.MICROSOFT_CLIENT_SECRET,
    server_metadata_url=(
        f"https://login.microsoftonline.com/{settings.MICROSOFT_TENANT_ID}"
        "/v2.0/.well-known/openid-configuration"
    ),
    client_kwargs={"scope": "openid email profile"},
)
