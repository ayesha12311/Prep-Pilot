from authlib.integrations.starlette_client import OAuth
from app.core.config import settings

# One shared OAuth object for the whole app.
# Later we'll register GitHub and Microsoft here too.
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