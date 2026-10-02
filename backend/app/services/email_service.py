import httpx
from app.core.config import settings

def send_reset_email(to_email: str, reset_link: str) -> None:
    if not settings.SENDGRID_API_KEY:   # dev mode: print link in the terminal
        print(f"\n[DEV] Password reset link for {to_email}:\n{reset_link}\n")
        return
    httpx.post(
        "https://api.sendgrid.com/v3/mail/send",
        headers={"Authorization": f"Bearer {settings.SENDGRID_API_KEY}"},
        json={
            "personalizations": [{"to": [{"email": to_email}]}],
            "from": {"email": settings.EMAIL_FROM},
            "subject": "Reset your Prep-Pilot password",
            "content": [{"type": "text/plain",
                         "value": f"Reset your password (valid 30 minutes):\n{reset_link}\n\nIgnore this email if you didn't request it."}],
        },
        timeout=10,
    )