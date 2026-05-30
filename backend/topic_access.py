import uuid

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from models import Card, Topic, User


async def get_owned_topic(
    session: AsyncSession, user: User, topic_id: uuid.UUID
) -> Topic:
    topic = await session.get(Topic, topic_id)
    if topic is None or topic.user_id != user.id:
        raise HTTPException(status_code=404, detail="topic not found")
    return topic


async def get_owned_card(
    session: AsyncSession, user: User, card_id: uuid.UUID
) -> tuple[Card, Topic]:
    result = await session.execute(
        select(Card)
        .where(Card.id == card_id)
        .options(selectinload(Card.topic))
    )
    card = result.scalar_one_or_none()
    if card is None or card.topic is None or card.topic.user_id != user.id:
        raise HTTPException(status_code=404, detail="question not found")
    return card, card.topic
