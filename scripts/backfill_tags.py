#!/usr/bin/env python3
"""Backfill AI tags for untagged decks (run from repo root with backend venv)."""

import asyncio
import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

from dotenv import load_dotenv

load_dotenv(ROOT / ".env")

from database import AsyncSessionLocal
from models import User
from sqlalchemy import select
from tag_service import backfill_tags_for_user


async def main() -> None:
    email = os.environ.get("BACKFILL_USER_EMAIL", "").strip()
    async with AsyncSessionLocal() as session:
        if email:
            result = await session.execute(select(User).where(User.email == email))
            user = result.scalar_one_or_none()
            if user is None:
                print(f"No user with email {email}", file=sys.stderr)
                sys.exit(1)
        else:
            result = await session.execute(select(User).limit(1))
            user = result.scalar_one_or_none()
            if user is None:
                print("No users in database", file=sys.stderr)
                sys.exit(1)

        stats = await backfill_tags_for_user(session, user.id, limit=200)
        await session.commit()
        print(stats)


if __name__ == "__main__":
    asyncio.run(main())
