import logging
import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from database import get_db
from deps import get_current_user
from generation import generate_cards_for_topic, persist_generated_cards
from intent import interpret_learning_intent, resolve_card_count
from models import Topic, User
from schemas import LearnRequest, LearnResponse, TopicAddRequest
from tag_service import apply_tag_names_to_topic, list_user_tags
from topic_access import get_owned_topic
from topic_reads import build_topic_read
from topic_title import topic_titles_match

router = APIRouter(tags=["learn"])
logger = logging.getLogger(__name__)


def _openrouter_http_error(e: RuntimeError) -> HTTPException:
    msg = str(e)
    if "OPENROUTER_API_KEY" in msg:
        return HTTPException(
            status_code=503, detail="OpenRouter is not configured on the server"
        )
    if "invalid JSON" in msg or "invalid cards" in msg or "no valid cards" in msg:
        logger.warning("Card generation parse failed: %s", msg[:1000])
        return HTTPException(
            status_code=502,
            detail="Could not build practice questions. Please try again.",
        )
    logger.warning("OpenRouter request failed: %s", msg[:1000])
    return HTTPException(
        status_code=502,
        detail="The AI service is temporarily unavailable. Please try again in a minute.",
    )


@router.post("/api/learn", response_model=LearnResponse)
async def learn_from_input(
    body: LearnRequest,
    session: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> LearnResponse:
    catalog = await list_user_tags(session, user.id)
    existing_tag_names = [t.name for t in catalog]

    try:
        intent = await interpret_learning_intent(
            body.input, existing_tag_names=existing_tag_names
        )
    except RuntimeError as e:
        raise _openrouter_http_error(e) from e

    existing = await session.execute(
        select(Topic)
        .where(Topic.user_id == user.id)
        .order_by(Topic.created_at.desc())
    )
    topic: Topic | None = None
    for candidate in existing.scalars():
        if topic_titles_match(candidate.title, intent.title):
            topic = candidate
            break

    if topic is None:
        topic = Topic(
            user_id=user.id,
            title=intent.title.strip(),
            description=intent.description.strip() if intent.description else None,
            card_type=intent.card_type,
        )
        session.add(topic)
        await session.flush()
        reused = False
    else:
        reused = True

    try:
        items = await generate_cards_for_topic(
            topic=topic,
            context=intent.generation_context,
            count=intent.card_count,
        )
        inserted = await persist_generated_cards(session, topic.id, items)
    except RuntimeError as e:
        raise _openrouter_http_error(e) from e
    except Exception:
        await session.rollback()
        raise

    if intent.tags:
        await apply_tag_names_to_topic(
            session,
            user_id=user.id,
            topic_id=topic.id,
            names=intent.tags,
            merge=reused,
        )

    await session.commit()
    await session.refresh(topic)

    if reused:
        message = (
            f"Added {inserted} more question{'s' if inserted != 1 else ''} "
            f"to {topic.title}."
        )
    else:
        message = (
            f"Made {inserted} practice question{'s' if inserted != 1 else ''} for you."
        )
    return LearnResponse(
        topic=await build_topic_read(session, topic),
        cards_created=inserted,
        message=message,
    )


@router.post("/api/topics/{topic_id}/add", response_model=LearnResponse)
async def add_to_topic(
    topic_id: uuid.UUID,
    body: TopicAddRequest,
    session: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> LearnResponse:
    topic = await get_owned_topic(session, user, topic_id)

    catalog = await list_user_tags(session, user.id)
    existing_tag_names = [t.name for t in catalog]

    try:
        intent = await interpret_learning_intent(
            body.input, existing_tag_names=existing_tag_names
        )
        count = resolve_card_count(body.input, intent.card_count)
        items = await generate_cards_for_topic(
            topic=topic,
            context="\n\n".join(
                [
                    intent.generation_context,
                    f"Stay aligned with topic: {topic.title}",
                    f"Generate exactly {count} question{'s' if count != 1 else ''}.",
                ]
            ),
            count=count,
        )
        inserted = await persist_generated_cards(session, topic.id, items)
    except RuntimeError as e:
        raise _openrouter_http_error(e) from e

    if intent.tags:
        await apply_tag_names_to_topic(
            session,
            user_id=user.id,
            topic_id=topic.id,
            names=intent.tags,
            merge=True,
        )

    await session.commit()
    await session.refresh(topic)

    return LearnResponse(
        topic=await build_topic_read(session, topic),
        cards_created=inserted,
        message=f"Added {inserted} more question{'s' if inserted != 1 else ''}.",
    )
