#!/usr/bin/env python3
"""Verify Feynman explain → grade → SM-2 flow (in-process or HTTP)."""

from __future__ import annotations

import argparse
import asyncio
import json
import os
import sys
import uuid
from unittest.mock import AsyncMock, patch

# backend on path
_BACKEND = os.path.join(os.path.dirname(__file__), "..", "backend")
sys.path.insert(0, _BACKEND)

from grading import GradeResult  # noqa: E402


def _mock_grade(*_args, **_kwargs) -> GradeResult:
    return GradeResult(
        passed=True,
        score=8,
        understanding_level="strong",
        gaps=[],
        feedback="Mock grader: clear plain-language explanation.",
        follow_up_question=None,
    )


async def verify_in_process() -> None:
    from database import AsyncSessionLocal, engine, Base
    from models import Card, CardSchedule, Explanation, Topic
    from routers.explanations import post_explanation
    from schemas import ExplanationCreate
    from sm2 import initial_schedule

    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    async with AsyncSessionLocal() as session:
        topic = Topic(
            title="Verify Feynman",
            description="test",
            card_type="concept",
        )
        session.add(topic)
        await session.commit()
        await session.refresh(topic)
        topic_id = topic.id

    import database

    await _seed_card(topic_id, database.AsyncSessionLocal)

    async with database.AsyncSessionLocal() as session:
        from sqlalchemy import select

        from models import Card

        card = (
            await session.execute(
                select(Card).where(Card.topic_id == topic_id).limit(1)
            )
        ).scalar_one()
        card_id = card.id

    mock = AsyncMock(side_effect=_mock_grade)
    with patch("routers.explanations.grade_explanation", mock):
        async with AsyncSessionLocal() as session:
            body = ExplanationCreate(
                card_id=card_id,
                text=(
                    "Plants take in sunlight, water, and carbon dioxide to make food "
                    "and give off oxygen as a byproduct."
                ),
            )
            resp = await post_explanation(body, session)

    assert resp.explanation.passed, "expected pass"
    assert resp.reference
    assert resp.schedule.interval_days >= 1

    async with AsyncSessionLocal() as session:
        from sqlalchemy import func, select

        n = await session.scalar(select(func.count()).select_from(Explanation)) or 0
        assert n >= 1

    print("in-process: pass")


def _seed_card_for_topic(topic_id: str, base: str) -> None:
    """Insert a due card into the same DB the API uses."""
    import importlib
    from pathlib import Path

    from dotenv import load_dotenv

    load_dotenv(Path(__file__).resolve().parent.parent / ".env")
    db_url = os.environ.get("DATABASE_URL", "").strip()
    if not db_url and ":8001" in base:
        password = os.environ.get("POSTGRES_PASSWORD", "")
        if password:
            from urllib.parse import quote_plus

            db_url = (
                f"postgresql+asyncpg://postgres:{quote_plus(password)}"
                "@127.0.0.1:5432/learner"
            )
    prev = os.environ.get("DATABASE_URL")
    if db_url:
        os.environ["DATABASE_URL"] = db_url
    try:
        import database

        importlib.reload(database)
        asyncio.run(_seed_card(uuid.UUID(topic_id), database.AsyncSessionLocal))
    finally:
        if db_url:
            if prev is None:
                os.environ.pop("DATABASE_URL", None)
            else:
                os.environ["DATABASE_URL"] = prev


async def _seed_card(topic_id: uuid.UUID, session_factory=None) -> None:
    if session_factory is None:
        from database import AsyncSessionLocal

        session_factory = AsyncSessionLocal
    from models import Card, CardSchedule
    from sm2 import initial_schedule

    async with session_factory() as session:
        ease, interval, next_at = initial_schedule()
        card = Card(
            topic_id=topic_id,
            front="Explain gravity for a beginner.",
            back="Gravity is the attraction between masses; on Earth it pulls objects toward the center.",
        )
        session.add(card)
        await session.flush()
        session.add(
            CardSchedule(
                card_id=card.id,
                ease_factor=ease,
                interval_days=interval,
                next_review_at=next_at,
            )
        )
        await session.commit()


def verify_http(base: str) -> None:
    import urllib.error
    import urllib.request

    def req(method: str, path: str, data: dict | None = None) -> tuple[int, dict]:
        url = f"{base.rstrip('/')}{path}"
        body = None if data is None else json.dumps(data).encode()
        headers = {"Content-Type": "application/json"} if data else {}
        request = urllib.request.Request(url, data=body, headers=headers, method=method)
        try:
            with urllib.request.urlopen(request, timeout=30) as r:
                return r.status, json.loads(r.read().decode())
        except urllib.error.HTTPError as e:
            return e.code, json.loads(e.read().decode())

    code, health = req("GET", "/api/health")
    assert code == 200 and health.get("status") == "ok", health

    code, topic = req(
        "POST",
        "/api/topics",
        {"title": "HTTP verify", "card_type": "concept", "description": None},
    )
    assert code == 200, topic
    topic_id = topic["id"]
    _seed_card_for_topic(topic_id, base)

    code, review = req("GET", "/api/review")
    assert code == 200 and isinstance(review, list), review
    assert review, f"expected due cards after seed, got {review!r}"
    assert "prompt" in review[0] and "back" not in review[0]

    card_id = review[0]["card_id"]
    text = (
        "Gravity pulls things toward each other. On Earth, that means objects fall "
        "down toward the ground because the planet's mass attracts them."
    )

    if os.environ.get("OPENROUTER_API_KEY", "").strip():
        code, result = req(
            "POST",
            "/api/explanations",
            {"card_id": card_id, "text": text},
        )
        assert code == 200, result
        assert "explanation" in result and "reference" in result
        print(f"http: graded pass={result['explanation']['passed']}")
    else:
        code, err = req("POST", "/api/explanations", {"card_id": card_id, "text": text})
        assert code == 503, err
        print("http: explanations returns 503 without OPENROUTER_API_KEY (expected)")

    code, dep = req(
        "POST",
        "/api/answers",
        {"card_id": card_id, "correct": True},
    )
    assert code == 410, dep

    code, progress = req("GET", "/api/progress")
    assert code == 200 and "explanations_total" in progress, progress
    print("http: OK")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--http", metavar="BASE", help="Also hit running HTTP API")
    args = parser.parse_args()

    if os.environ.get("FEYNMAN_MOCK_GRADE", "1") == "1":
        asyncio.run(verify_in_process())
    else:
        print("skip in-process (FEYNMAN_MOCK_GRADE=0)")

    if args.http:
        verify_http(args.http)


if __name__ == "__main__":
    main()
