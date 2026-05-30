import os
import uuid
from datetime import datetime, timedelta, timezone

from fastapi import Cookie, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from auth_tokens import hash_token, verify_token
from database import get_db
from models import Session as DbSession
from models import User

SESSION_COOKIE = "learner_session"


def _session_days() -> int:
    return int(os.environ.get("SESSION_DAYS", "30"))


def _cookie_secure() -> bool:
    return os.environ.get("COOKIE_SECURE", "true").lower() in ("1", "true", "yes")


async def get_current_user(
    session: AsyncSession = Depends(get_db),
    learner_session: str | None = Cookie(default=None, alias=SESSION_COOKIE),
) -> User:
    raw = learner_session
    if not raw:
        raise HTTPException(status_code=401, detail="Not signed in")

    token_hash = hash_token(raw)
    result = await session.execute(
        select(DbSession, User)
        .join(User, DbSession.user_id == User.id)
        .where(DbSession.token_hash == token_hash)
    )
    row = result.first()
    if row is None:
        raise HTTPException(status_code=401, detail="Not signed in")

    db_session, user = row
    now = datetime.now(timezone.utc)
    expires = db_session.expires_at
    if expires.tzinfo is None:
        expires = expires.replace(tzinfo=timezone.utc)
    if expires <= now:
        await session.delete(db_session)
        await session.commit()
        raise HTTPException(status_code=401, detail="Session expired")

    return user


def session_expires_at() -> datetime:
    return datetime.now(timezone.utc) + timedelta(days=_session_days())


def cookie_kwargs() -> dict:
    return {
        "httponly": True,
        "secure": _cookie_secure(),
        "samesite": "lax",
        "max_age": _session_days() * 86400,
        "path": "/",
    }


async def create_session_row(
    session: AsyncSession, user_id: uuid.UUID, raw_token: str
) -> DbSession:
    row = DbSession(
        user_id=user_id,
        token_hash=hash_token(raw_token),
        expires_at=session_expires_at(),
    )
    session.add(row)
    await session.flush()
    return row
