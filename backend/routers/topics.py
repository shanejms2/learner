import json
import uuid

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import ValidationError
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from card_chat import chat_with_card, refine_topic_explanation
from database import get_db
from deps import get_current_user
from generation import generate_cards_for_topic, persist_generated_cards
from models import Card, CardSchedule, Topic, TopicTag, User
from tag_service import auto_tag_single_topic, replace_topic_tags
from topic_access import get_owned_card, get_owned_topic
from topic_reads import build_topic_read, build_topic_reads
from schemas import (
    CardChatRequest,
    CardChatResponse,
    CardRead,
    CardUpdate,
    GenerateRequest,
    RegenerateCardRequest,
    TopicCreate,
    TopicRead,
    TopicRefineRequest,
    TopicRefineResponse,
    TopicTagsUpdate,
    TopicUpdate,
)
from sm2 import utcnow

router = APIRouter(tags=["topics"])


@router.post("/api/topics", response_model=TopicRead)
async def create_topic(
    body: TopicCreate,
    session: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> Topic:
    topic = Topic(
        user_id=user.id,
        title=body.title.strip(),
        description=body.description.strip() if body.description else None,
        card_type=body.card_type,
    )
    session.add(topic)
    await session.commit()
    await session.refresh(topic)
    return await build_topic_read(session, topic)


@router.get("/api/topics", response_model=list[TopicRead])
async def list_topics(
    tag_id: uuid.UUID | None = Query(default=None),
    untagged: bool = Query(default=False),
    session: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[TopicRead]:
    stmt = select(Topic).where(Topic.user_id == user.id)
    if tag_id is not None:
        stmt = (
            stmt.join(TopicTag, TopicTag.topic_id == Topic.id)
            .where(TopicTag.tag_id == tag_id)
            .distinct()
        )
    elif untagged:
        tagged_ids = select(TopicTag.topic_id).distinct()
        stmt = stmt.where(Topic.id.not_in(tagged_ids))
    stmt = stmt.order_by(Topic.created_at.desc())
    result = await session.execute(stmt)
    topics = list(result.scalars().all())
    return await build_topic_reads(session, topics)


@router.get("/api/topics/{topic_id}", response_model=TopicRead)
async def get_topic(
    topic_id: uuid.UUID,
    session: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> TopicRead:
    topic = await get_owned_topic(session, user, topic_id)
    return await build_topic_read(session, topic)


@router.post("/api/topics/{topic_id}/auto-tag", response_model=TopicRead)
async def auto_tag_topic(
    topic_id: uuid.UUID,
    session: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> TopicRead:
    """AI-tag one untagged deck (for progressive backfill UI)."""
    topic = await get_owned_topic(session, user, topic_id)
    try:
        await auto_tag_single_topic(session, user.id, topic_id)
    except RuntimeError as e:
        msg = str(e)
        if "OPENROUTER_API_KEY" in msg:
            raise HTTPException(
                status_code=503, detail="OpenRouter is not configured on the server"
            ) from e
        raise HTTPException(status_code=502, detail=msg) from e
    await session.commit()
    await session.refresh(topic)
    return await build_topic_read(session, topic)


@router.put("/api/topics/{topic_id}/tags", response_model=TopicRead)
async def set_topic_tags(
    topic_id: uuid.UUID,
    body: TopicTagsUpdate,
    session: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> TopicRead:
    topic = await get_owned_topic(session, user, topic_id)
    await replace_topic_tags(
        session,
        user_id=user.id,
        topic_id=topic.id,
        tag_ids=list(body.tag_ids),
    )
    await session.commit()
    return await build_topic_read(session, topic)


@router.patch("/api/topics/{topic_id}", response_model=TopicRead)
async def update_topic(
    topic_id: uuid.UUID,
    body: TopicUpdate,
    session: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> TopicRead:
    topic = await get_owned_topic(session, user, topic_id)

    topic.title = body.title.strip()
    topic.description = body.description.strip() if body.description else None
    if body.card_type is not None:
        topic.card_type = body.card_type
    await session.commit()
    await session.refresh(topic)
    return await build_topic_read(session, topic)


@router.delete("/api/topics/{topic_id}")
async def delete_topic(
    topic_id: uuid.UUID,
    session: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict[str, bool]:
    topic = await get_owned_topic(session, user, topic_id)

    await session.delete(topic)
    await session.commit()
    return {"deleted": True}


@router.post("/api/topics/{topic_id}/refine", response_model=TopicRefineResponse)
async def refine_topic(
    topic_id: uuid.UUID,
    body: TopicRefineRequest,
    session: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> TopicRefineResponse:
    topic = await get_owned_topic(session, user, topic_id)

    card_result = await session.execute(
        select(Card).where(Card.topic_id == topic_id).order_by(Card.created_at.asc()).limit(1)
    )
    primary_card = card_result.scalar_one_or_none()

    try:
        result = await refine_topic_explanation(
            topic=topic, card=primary_card, message=body.message
        )
    except json.JSONDecodeError as e:
        raise HTTPException(
            status_code=502,
            detail="The helper returned an invalid response. Please try again.",
        ) from e
    except ValidationError as e:
        raise HTTPException(
            status_code=502,
            detail="The helper returned an incomplete response. Please try again.",
        ) from e
    except RuntimeError as e:
        msg = str(e)
        if "OPENROUTER_API_KEY" in msg:
            raise HTTPException(
                status_code=503, detail="The helper is not set up on the server"
            ) from e
        raise HTTPException(status_code=502, detail=msg) from e

    topic.description = result.description.strip()
    card_id: uuid.UUID | None = None
    if primary_card is not None:
        card_id = primary_card.id
        if result.memory_hook is not None:
            hook = result.memory_hook.strip()
            primary_card.memory_hook = hook if hook else None

    await session.commit()

    return TopicRefineResponse(
        reply=result.reply.strip(),
        description=topic.description,
        memory_hook=primary_card.memory_hook if primary_card else result.memory_hook,
        card_id=card_id,
    )


@router.get("/api/topics/{topic_id}/cards", response_model=list[CardRead])
async def list_cards(
    topic_id: uuid.UUID, session: AsyncSession = Depends(get_db)
) -> list[CardRead]:
    topic = await session.get(Topic, topic_id)
    if topic is None:
        raise HTTPException(status_code=404, detail="topic not found")

    result = await session.execute(
        select(Card, CardSchedule)
        .outerjoin(CardSchedule, CardSchedule.card_id == Card.id)
        .where(Card.topic_id == topic_id)
        .order_by(Card.created_at.asc())
    )
    rows = result.all()
    out: list[CardRead] = []
    for card, sched in rows:
        out.append(
            CardRead(
                id=card.id,
                topic_id=card.topic_id,
                front=card.front,
                back=card.back,
                memory_hook=card.memory_hook,
                ease_factor=sched.ease_factor if sched else None,
                interval_days=sched.interval_days if sched else None,
                next_review_at=sched.next_review_at if sched else None,
            )
        )
    return out


@router.post("/api/topics/{topic_id}/generate")
async def generate_topic_cards(
    topic_id: uuid.UUID,
    body: GenerateRequest,
    session: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict[str, int]:
    topic = await get_owned_topic(session, user, topic_id)

    try:
        items = await generate_cards_for_topic(
            topic=topic,
            context=body.context,
            count=body.count,
        )
    except RuntimeError as e:
        msg = str(e)
        if "OPENROUTER_API_KEY" in msg:
            raise HTTPException(
                status_code=503, detail="OpenRouter is not configured on the server"
            ) from e
        raise HTTPException(status_code=502, detail=msg) from e

    inserted = await persist_generated_cards(session, topic_id, items)
    return {"inserted": inserted}


@router.patch("/api/cards/{card_id}", response_model=CardRead)
async def update_card(
    card_id: uuid.UUID,
    body: CardUpdate,
    session: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> CardRead:
    card, _topic = await get_owned_card(session, user, card_id)

    card.front = body.front.strip()
    card.back = body.back.strip()
    card.memory_hook = (
        body.memory_hook.strip()
        if body.memory_hook and body.memory_hook.strip()
        else None
    )
    await session.commit()

    sched_result = await session.execute(
        select(CardSchedule).where(CardSchedule.card_id == card.id)
    )
    sched = sched_result.scalar_one_or_none()
    return CardRead(
        id=card.id,
        topic_id=card.topic_id,
        front=card.front,
        back=card.back,
        memory_hook=card.memory_hook,
        ease_factor=sched.ease_factor if sched else None,
        interval_days=sched.interval_days if sched else None,
        next_review_at=sched.next_review_at if sched else None,
    )


@router.delete("/api/cards/{card_id}")
async def delete_card(
    card_id: uuid.UUID,
    session: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict[str, bool]:
    card, _topic = await get_owned_card(session, user, card_id)

    await session.delete(card)
    await session.commit()
    return {"deleted": True}


@router.post("/api/cards/{card_id}/chat", response_model=CardChatResponse)
async def chat_on_card(
    card_id: uuid.UUID,
    body: CardChatRequest,
    session: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> CardChatResponse:
    card, topic = await get_owned_card(session, user, card_id)

    try:
        result = await chat_with_card(topic=topic, card=card, message=body.message)
    except json.JSONDecodeError as e:
        raise HTTPException(
            status_code=502,
            detail="The helper returned an invalid response. Please try again.",
        ) from e
    except ValidationError as e:
        raise HTTPException(
            status_code=502,
            detail="The helper returned an incomplete response. Please try again.",
        ) from e
    except RuntimeError as e:
        msg = str(e)
        if "OPENROUTER_API_KEY" in msg:
            raise HTTPException(
                status_code=503, detail="The helper is not set up on the server"
            ) from e
        raise HTTPException(status_code=502, detail=msg) from e

    card.front = result.front.strip()
    card.back = result.back.strip()
    card.memory_hook = (
        result.memory_hook.strip()
        if result.memory_hook and result.memory_hook.strip()
        else None
    )
    await session.commit()

    sched_result = await session.execute(
        select(CardSchedule).where(CardSchedule.card_id == card.id)
    )
    sched = sched_result.scalar_one_or_none()
    card_read = CardRead(
        id=card.id,
        topic_id=card.topic_id,
        front=card.front,
        back=card.back,
        memory_hook=card.memory_hook,
        ease_factor=sched.ease_factor if sched else None,
        interval_days=sched.interval_days if sched else None,
        next_review_at=sched.next_review_at if sched else None,
    )
    return CardChatResponse(reply=result.reply.strip(), card=card_read)


@router.post("/api/cards/{card_id}/regenerate", response_model=CardRead)
async def regenerate_card(
    card_id: uuid.UUID,
    body: RegenerateCardRequest,
    session: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> CardRead:
    card, topic = await get_owned_card(session, user, card_id)

    context = "\n\n".join(
        [
            "Improve this existing practice question for a child.",
            f"Current question: {card.front}",
            f"Current answer guide: {card.back}",
            f"Current memory trick: {card.memory_hook or 'none'}",
            f"What to change: {body.instructions.strip()}",
        ]
    )
    try:
        items = await generate_cards_for_topic(topic=topic, context=context, count=1)
    except RuntimeError as e:
        msg = str(e)
        if "OPENROUTER_API_KEY" in msg:
            raise HTTPException(
                status_code=503, detail="The helper is not set up on the server"
            ) from e
        raise HTTPException(status_code=502, detail=msg) from e

    item = items[0]
    card.front = item.front.strip()
    card.back = item.back.strip()
    card.memory_hook = (
        item.memory_hook.strip()
        if item.memory_hook and item.memory_hook.strip()
        else None
    )
    await session.commit()

    sched_result = await session.execute(
        select(CardSchedule).where(CardSchedule.card_id == card.id)
    )
    sched = sched_result.scalar_one_or_none()
    return CardRead(
        id=card.id,
        topic_id=card.topic_id,
        front=card.front,
        back=card.back,
        memory_hook=card.memory_hook,
        ease_factor=sched.ease_factor if sched else None,
        interval_days=sched.interval_days if sched else None,
        next_review_at=sched.next_review_at if sched else None,
    )
