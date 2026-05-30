import uuid

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from database import get_db
from deps import get_current_user
from models import Card, CardSchedule, Explanation, Topic, User
from topic_access import get_owned_topic
from schemas import ProgressRead, ReviewItem
from sm2 import utcnow

router = APIRouter(tags=["review"])


@router.get("/api/review", response_model=list[ReviewItem])
async def get_review(
    limit: int = Query(default=20, ge=1, le=100),
    include_all: bool = Query(default=False),
    topic_id: uuid.UUID | None = Query(default=None),
    session: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[ReviewItem]:
    if topic_id is not None:
        await get_owned_topic(session, user, topic_id)

    now = utcnow()
    stmt = (
        select(Card, Topic, CardSchedule)
        .join(Topic, Card.topic_id == Topic.id)
        .join(CardSchedule, Card.id == CardSchedule.card_id)
        .where(Topic.user_id == user.id)
        .order_by(CardSchedule.next_review_at.asc())
        .limit(limit)
    )
    if not include_all:
        stmt = stmt.where(CardSchedule.next_review_at <= now)
    if topic_id:
        stmt = stmt.where(Card.topic_id == topic_id)
    result = await session.execute(stmt)
    out: list[ReviewItem] = []
    for card, topic, _sched in result.all():
        out.append(
            ReviewItem(
                card_id=card.id,
                topic_id=topic.id,
                topic_title=topic.title,
                card_type=topic.card_type,
                prompt=card.front,
                reference=card.back,
                memory_hook=card.memory_hook,
            )
        )
    return out


@router.post("/api/answers")
async def post_answer_deprecated() -> None:
    raise HTTPException(
        status_code=410,
        detail="POST /api/answers is removed. Submit explanations via POST /api/explanations.",
    )


@router.get("/api/progress", response_model=ProgressRead)
async def get_progress(
    session: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> ProgressRead:
    now = utcnow()
    topics_c = (
        await session.scalar(
            select(func.count()).select_from(Topic).where(Topic.user_id == user.id)
        )
        or 0
    )
    cards_c = (
        await session.scalar(
            select(func.count())
            .select_from(Card)
            .join(Topic, Card.topic_id == Topic.id)
            .where(Topic.user_id == user.id)
        )
        or 0
    )
    due_c = (
        await session.scalar(
            select(func.count())
            .select_from(CardSchedule)
            .join(Card, CardSchedule.card_id == Card.id)
            .join(Topic, Card.topic_id == Topic.id)
            .where(Topic.user_id == user.id, CardSchedule.next_review_at <= now)
        )
        or 0
    )
    explanations_c = (
        await session.scalar(
            select(func.count())
            .select_from(Explanation)
            .join(Card, Explanation.card_id == Card.id)
            .join(Topic, Card.topic_id == Topic.id)
            .where(Topic.user_id == user.id)
        )
        or 0
    )
    passed_c = (
        await session.scalar(
            select(func.count())
            .select_from(Explanation)
            .join(Card, Explanation.card_id == Card.id)
            .join(Topic, Card.topic_id == Topic.id)
            .where(Topic.user_id == user.id, Explanation.passed.is_(True))
        )
        or 0
    )
    return ProgressRead(
        topics=int(topics_c),
        cards=int(cards_c),
        due_now=int(due_c),
        explanations_total=int(explanations_c),
        explanations_passed=int(passed_c),
    )
