import uuid

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from models import Card, CardSchedule, Explanation, Topic
from schemas import TagRead, TopicRead
from sm2 import utcnow
from tag_service import tags_for_topic, tags_for_topics


def _tags_to_read(tags) -> list[TagRead]:
    return [TagRead(id=t.id, name=t.name) for t in tags]


async def build_topic_read(session: AsyncSession, topic: Topic) -> TopicRead:
    now = utcnow()
    cards_count = (
        await session.scalar(
            select(func.count()).select_from(Card).where(Card.topic_id == topic.id)
        )
        or 0
    )
    due_count = (
        await session.scalar(
            select(func.count())
            .select_from(Card)
            .join(CardSchedule, Card.id == CardSchedule.card_id)
            .where(Card.topic_id == topic.id, CardSchedule.next_review_at <= now)
        )
        or 0
    )
    last_practiced_at = await session.scalar(
        select(func.max(Explanation.created_at))
        .join(Card, Explanation.card_id == Card.id)
        .where(Card.topic_id == topic.id)
    )
    tags = await tags_for_topic(session, topic.id)
    return TopicRead(
        id=topic.id,
        title=topic.title,
        description=topic.description,
        card_type=topic.card_type,
        created_at=topic.created_at,
        cards_count=int(cards_count),
        due_count=int(due_count),
        last_practiced_at=last_practiced_at,
        tags=_tags_to_read(tags),
    )


async def build_topic_reads(
    session: AsyncSession, topics: list[Topic]
) -> list[TopicRead]:
    if not topics:
        return []
    now = utcnow()
    topic_ids = [t.id for t in topics]
    tags_map = await tags_for_topics(session, topic_ids)

    cards_counts: dict[uuid.UUID, int] = {}
    due_counts: dict[uuid.UUID, int] = {}
    last_practiced: dict[uuid.UUID, object] = {}

    cards_result = await session.execute(
        select(Card.topic_id, func.count())
        .where(Card.topic_id.in_(topic_ids))
        .group_by(Card.topic_id)
    )
    for tid, cnt in cards_result.all():
        cards_counts[tid] = int(cnt)

    due_result = await session.execute(
        select(Card.topic_id, func.count())
        .join(CardSchedule, Card.id == CardSchedule.card_id)
        .where(Card.topic_id.in_(topic_ids), CardSchedule.next_review_at <= now)
        .group_by(Card.topic_id)
    )
    for tid, cnt in due_result.all():
        due_counts[tid] = int(cnt)

    lp_result = await session.execute(
        select(Card.topic_id, func.max(Explanation.created_at))
        .join(Explanation, Explanation.card_id == Card.id)
        .where(Card.topic_id.in_(topic_ids))
        .group_by(Card.topic_id)
    )
    for tid, ts in lp_result.all():
        last_practiced[tid] = ts

    out: list[TopicRead] = []
    for topic in topics:
        out.append(
            TopicRead(
                id=topic.id,
                title=topic.title,
                description=topic.description,
                card_type=topic.card_type,
                created_at=topic.created_at,
                cards_count=cards_counts.get(topic.id, 0),
                due_count=due_counts.get(topic.id, 0),
                last_practiced_at=last_practiced.get(topic.id),
                tags=_tags_to_read(tags_map.get(topic.id, [])),
            )
        )
    return out
