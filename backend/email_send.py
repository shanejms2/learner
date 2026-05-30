import json
import logging
import os

import httpx

logger = logging.getLogger(__name__)


class EmailSendError(RuntimeError):
    """Raised when the transactional email provider rejects the send."""

    def __init__(self, message: str, *, user_message: str | None = None):
        super().__init__(message)
        self.user_message = user_message or message


def _magic_link_url(raw_token: str) -> str:
    base = os.environ.get(
        "MAGIC_LINK_BASE_URL", "http://127.0.0.1:3001/auth/verify"
    ).rstrip("/")
    return f"{base}?token={raw_token}"


async def send_magic_link(email: str, raw_token: str) -> None:
    link = _magic_link_url(raw_token)
    dev_log = os.environ.get("EMAIL_DEV_LOG", "").lower() in ("1", "true", "yes")
    api_key = os.environ.get("RESEND_API_KEY", "").strip()

    if dev_log or not api_key:
        logger.info("Magic link for %s: %s", email, link)
        return

    from_addr = os.environ.get("EMAIL_FROM", "Learner <onboarding@resend.dev>")
    subject = "Sign in to Learner"
    html = f"""
    <p>Click the link below to sign in. It expires in a few minutes.</p>
    <p><a href="{link}">Sign in to Learner</a></p>
    <p>If you did not request this, you can ignore this email.</p>
    """
    text = f"Sign in to Learner: {link}\n\nIf you did not request this, ignore this email."

    async with httpx.AsyncClient(timeout=30.0) as client:
        resp = await client.post(
            "https://api.resend.com/emails",
            headers={
                "Authorization": f"Bearer {api_key}",
                "Content-Type": "application/json",
            },
            json={
                "from": from_addr,
                "to": [email],
                "subject": subject,
                "html": html,
                "text": text,
            },
        )
    if resp.status_code >= 400:
        logger.error("Resend error %s: %s", resp.status_code, resp.text)
        user_message = _resend_user_message(resp.status_code, resp.text, email)
        raise EmailSendError("Could not send email", user_message=user_message)


def _resend_user_message(status: int, body: str, recipient: str) -> str:
    """Map Resend API errors to text safe to show in the sign-in UI."""
    try:
        payload = json.loads(body)
        provider_msg = str(payload.get("message", ""))
    except json.JSONDecodeError:
        provider_msg = body

    if status == 403 and "only send testing emails to your own email" in provider_msg.lower():
        owner = os.environ.get("RESEND_TEST_RECIPIENT", "").strip() or os.environ.get(
            "LEGACY_OWNER_EMAIL", ""
        ).strip()
        hint = (
            f" For now, sign-in email only works for {owner}."
            if owner
            else " For now, only the app owner's email can receive sign-in links."
        )
        return (
            "This address can't receive sign-in email yet — the sending domain "
            "isn't fully set up on Resend."
            + hint
            + " The site owner needs to verify their domain at resend.com/domains "
            "and set EMAIL_FROM to that domain."
        )

    if status == 403:
        return (
            "Email provider rejected this send. Check RESEND_API_KEY and EMAIL_FROM "
            "on the server."
        )

    if status == 422:
        return "That doesn't look like a valid email address for sign-in."

    return "Could not send the sign-in email. Try again in a minute."
