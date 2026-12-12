from email.utils import parseaddr

import httpx
from app.core.config import settings


def _print_link(to_email: str, reset_link: str) -> None:
    print(f"\n[DEV] Password reset link for {to_email}:\n{reset_link}\n")


def send_reset_email(to_email: str, reset_link: str) -> None:
    """Send the reset link via SendGrid. Never raises: if SendGrid is not configured
    or the request fails, the link is printed to the terminal so reset still works."""
    if not settings.SENDGRID_API_KEY:   # dev mode: print link in the terminal
        _print_link(to_email, reset_link)
        return

    from_name, from_email = parseaddr(settings.EMAIL_FROM)
    try:
        res = httpx.post(
            "https://api.sendgrid.com/v3/mail/send",
            headers={"Authorization": f"Bearer {settings.SENDGRID_API_KEY}"},
            json={
                "personalizations": [{"to": [{"email": to_email}]}],
                "from": {"email": from_email, "name": from_name or "Prep-Pilot"},
                "subject": "Reset your Prep-Pilot password",
                "content": [{"type": "text/plain",
                             "value": f"Reset your password (valid {settings.RESET_TOKEN_EXPIRE_MINUTES} minutes):\n{reset_link}\n\nIgnore this email if you didn't request it."}],
            },
            timeout=10,
        )
        res.raise_for_status()
    except httpx.HTTPError as exc:
        print(f"[Email] SendGrid send failed ({exc}); falling back to terminal output.")
        _print_link(to_email, reset_link)
