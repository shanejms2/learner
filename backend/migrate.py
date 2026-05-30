import os
import uuid

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncConnection

from auth_tokens import normalize_email
from database import DATABASE_URL


async def _has_column(conn: AsyncConnection, table: str, column: str) -> bool:
    is_sqlite = DATABASE_URL.startswith("sqlite")
    if is_sqlite:
        result = await conn.execute(text(f"PRAGMA table_info({table})"))
        return any(row[1] == column for row in result.fetchall())
    result = await conn.execute(
        text(
            """
            SELECT 1 FROM information_schema.columns
            WHERE table_name = :table AND column_name = :column
            """
        ),
        {"table": table, "column": column},
    )
    return result.first() is not None


async def run_migrations(conn: AsyncConnection) -> None:
    """Create auth tables, add topics.user_id, backfill legacy topics."""
    is_sqlite = DATABASE_URL.startswith("sqlite")

    if not await _has_column(conn, "topics", "user_id"):
        if is_sqlite:
            await conn.execute(
                text("ALTER TABLE topics ADD COLUMN user_id TEXT REFERENCES users(id)")
            )
        else:
            await conn.execute(
                text(
                    """
                    ALTER TABLE topics
                    ADD COLUMN user_id UUID REFERENCES users(id)
                    """
                )
            )

    legacy_email = normalize_email(os.environ.get("LEGACY_OWNER_EMAIL", ""))
    if not legacy_email:
        return

    result = await conn.execute(
        text("SELECT id FROM users WHERE email = :email"),
        {"email": legacy_email},
    )
    row = result.first()
    if row is None:
        user_id = uuid.uuid4()
        await conn.execute(
            text(
                """
                INSERT INTO users (id, email, created_at, last_login_at)
                VALUES (:id, :email, CURRENT_TIMESTAMP, NULL)
                """
            ),
            {"id": str(user_id), "email": legacy_email},
        )
    else:
        user_id = row[0]

    await conn.execute(
        text(
            """
            UPDATE topics SET user_id = :user_id
            WHERE user_id IS NULL
            """
        ),
        {"user_id": str(user_id)},
    )

    if is_sqlite:
        result = await conn.execute(
            text(
                "SELECT name FROM sqlite_master WHERE type='table' AND name='tags'"
            )
        )
        has_tags = result.first() is not None
    else:
        result = await conn.execute(
            text(
                """
                SELECT 1 FROM information_schema.tables
                WHERE table_name = 'tags'
                """
            )
        )
        has_tags = result.first() is not None

    if not has_tags:
        if is_sqlite:
            await conn.execute(
                text(
                    """
                    CREATE TABLE tags (
                        id TEXT PRIMARY KEY,
                        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                        name VARCHAR(40) NOT NULL,
                        normalized_name VARCHAR(40) NOT NULL,
                        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                        UNIQUE (user_id, normalized_name)
                    )
                    """
                )
            )
            await conn.execute(
                text(
                    """
                    CREATE TABLE topic_tags (
                        topic_id TEXT NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
                        tag_id TEXT NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
                        PRIMARY KEY (topic_id, tag_id)
                    )
                    """
                )
            )
        else:
            await conn.execute(
                text(
                    """
                    CREATE TABLE tags (
                        id UUID PRIMARY KEY,
                        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                        name VARCHAR(40) NOT NULL,
                        normalized_name VARCHAR(40) NOT NULL,
                        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                        CONSTRAINT uq_tags_user_normalized UNIQUE (user_id, normalized_name)
                    )
                    """
                )
            )
            await conn.execute(
                text(
                    """
                    CREATE TABLE topic_tags (
                        topic_id UUID NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
                        tag_id UUID NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
                        PRIMARY KEY (topic_id, tag_id)
                    )
                    """
                )
            )

    if not await _has_column(conn, "explanations", "used_hint"):
        if is_sqlite:
            await conn.execute(
                text(
                    "ALTER TABLE explanations ADD COLUMN used_hint INTEGER NOT NULL DEFAULT 0"
                )
            )
        else:
            await conn.execute(
                text(
                    "ALTER TABLE explanations ADD COLUMN used_hint BOOLEAN NOT NULL DEFAULT FALSE"
                )
            )
