import os
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Cookie, Depends, HTTPException, Query, Request, Response
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from auth_tokens import generate_raw_token, hash_token, normalize_email, verify_token
from database import get_db
from deps import (
    SESSION_COOKIE,
    cookie_kwargs,
    create_session_row,
    get_current_user,
)
from email_send import EmailSendError, send_magic_link
from models import MagicLinkToken, Session as DbSession, User
from rate_limit import check_rate_limit
from schemas import AuthMeResponse, MagicLinkRequest, OkResponse

router = APIRouter(tags=["auth"])


def _magic_link_minutes() -> int:
    return int(os.environ.get("MAGIC_LINK_MINUTES", "15"))


@router.post("/api/auth/magic-link")
async def request_magic_link(
    body: MagicLinkRequest,
    request: Request,
    session: AsyncSession = Depends(get_db),
) -> OkResponse:
    email = normalize_email(body.email)
    if not email or "@" not in email:
        raise HTTPException(status_code=400, detail="Invalid email")

    client_ip = request.client.host if request.client else "unknown"
    if not check_rate_limit(f"email:{email}", limit=5, window_seconds=3600):
        return OkResponse(ok=True, message="If that email exists, we sent a link.")
    if not check_rate_limit(f"ip:{client_ip}", limit=30, window_seconds=3600):
        return OkResponse(ok=True, message="If that email exists, we sent a link.")

    raw_token = generate_raw_token()
    expires = datetime.now(timezone.utc) + timedelta(minutes=_magic_link_minutes())
    session.add(
        MagicLinkToken(
            email=email,
            token_hash=hash_token(raw_token),
            expires_at=expires,
        )
    )
    await session.commit()

    try:
        await send_magic_link(email, raw_token)
    except EmailSendError as e:
        raise HTTPException(status_code=503, detail=e.user_message) from e
    except RuntimeError as e:
        raise HTTPException(status_code=503, detail="Could not send email") from e

    return OkResponse(ok=True, message="If that email exists, we sent a link.")


@router.get("/api/auth/verify")
async def verify_magic_link(
    response: Response,
    token: str = Query(..., min_length=10),
    session: AsyncSession = Depends(get_db),
) -> OkResponse:
    token_hash = hash_token(token)
    result = await session.execute(
        select(MagicLinkToken).where(MagicLinkToken.token_hash == token_hash)
    )
    row = result.scalar_one_or_none()
    if row is None or row.used_at is not None:
        raise HTTPException(status_code=400, detail="Invalid or expired link")

    expires = row.expires_at
    if expires.tzinfo is None:
        expires = expires.replace(tzinfo=timezone.utc)
    if expires <= datetime.now(timezone.utc):
        raise HTTPException(status_code=400, detail="Invalid or expired link")

    if not verify_token(token, row.token_hash):
        raise HTTPException(status_code=400, detail="Invalid or expired link")

    email = row.email
    user_result = await session.execute(select(User).where(User.email == email))
    user = user_result.scalar_one_or_none()
    if user is None:
        user = User(email=email)
        session.add(user)
        await session.flush()

    now = datetime.now(timezone.utc)
    user.last_login_at = now
    row.used_at = now

    raw_session = generate_raw_token()
    await create_session_row(session, user.id, raw_session)
    await session.commit()

    response.set_cookie(SESSION_COOKIE, raw_session, **cookie_kwargs())
    return OkResponse(ok=True)


@router.post("/api/auth/logout")
async def logout_session(
    response: Response,
    session: AsyncSession = Depends(get_db),
    learner_session: str | None = Cookie(default=None, alias=SESSION_COOKIE),
) -> OkResponse:
    if learner_session:
        token_hash = hash_token(learner_session)
        result = await session.execute(
            select(DbSession).where(DbSession.token_hash == token_hash)
        )
        row = result.scalar_one_or_none()
        if row is not None:
            await session.delete(row)
            await session.commit()

    response.delete_cookie(SESSION_COOKIE, path="/")
    return OkResponse(ok=True)


@router.get("/api/auth/me", response_model=AuthMeResponse)
async def auth_me(user: User = Depends(get_current_user)) -> AuthMeResponse:
    return AuthMeResponse(id=user.id, email=user.email)
