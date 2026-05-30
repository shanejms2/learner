import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from database import get_db
from deps import get_current_user
from models import Tag, TopicTag, User
from schemas import TagBackfillResponse, TagCreate, TagReadWithCount, TagUpdate
from tag_match import find_semantic_match
from tag_service import (
    backfill_tags_for_user,
    delete_tag,
    rename_tag,
    topic_count_for_tag,
    user_tag_catalog,
)
from tag_util import display_tag_name, normalize_tag_name

router = APIRouter(tags=["tags"])


@router.get("/api/tags", response_model=list[TagReadWithCount])
async def list_tags(
    session: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[TagReadWithCount]:
    result = await session.execute(
        select(Tag).where(Tag.user_id == user.id).order_by(Tag.name.asc())
    )
    tags = list(result.scalars().all())
    out: list[TagReadWithCount] = []
    for tag in tags:
        count = await topic_count_for_tag(session, tag.id)
        out.append(
            TagReadWithCount(id=tag.id, name=tag.name, topic_count=int(count))
        )
    return out


@router.post("/api/tags", response_model=TagReadWithCount, status_code=201)
async def create_tag(
    body: TagCreate,
    session: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> TagReadWithCount:
    display = display_tag_name(body.name)
    normalized = normalize_tag_name(display)
    if not normalized:
        raise HTTPException(status_code=400, detail="Tag name cannot be empty")

    existing = await session.execute(
        select(Tag).where(Tag.user_id == user.id, Tag.normalized_name == normalized)
    )
    if existing.scalar_one_or_none() is not None:
        raise HTTPException(
            status_code=409,
            detail=f"A tag named “{display}” already exists",
        )

    catalog = await user_tag_catalog(session, user.id)
    semantic = find_semantic_match(display, catalog)
    if semantic is not None:
        raise HTTPException(
            status_code=409,
            detail=f"A similar tag already exists: “{semantic}”",
        )

    tag = Tag(user_id=user.id, name=display, normalized_name=normalized)
    session.add(tag)
    await session.commit()
    await session.refresh(tag)
    return TagReadWithCount(id=tag.id, name=tag.name, topic_count=0)


@router.patch("/api/tags/{tag_id}", response_model=TagReadWithCount)
async def update_tag(
    tag_id: uuid.UUID,
    body: TagUpdate,
    session: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> TagReadWithCount:
    tag = await rename_tag(session, user.id, tag_id, body.name)
    await session.commit()
    await session.refresh(tag)
    count = await topic_count_for_tag(session, tag.id)
    return TagReadWithCount(id=tag.id, name=tag.name, topic_count=int(count))


@router.post("/api/tags/backfill", response_model=TagBackfillResponse)
async def backfill_deck_tags(
    session: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> TagBackfillResponse:
    """AI-tag decks that have no tags yet; reuses semantically matching existing tags."""
    try:
        stats = await backfill_tags_for_user(session, user.id, limit=100)
    except RuntimeError as e:
        msg = str(e)
        if "OPENROUTER_API_KEY" in msg:
            raise HTTPException(
                status_code=503, detail="OpenRouter is not configured on the server"
            ) from e
        raise HTTPException(status_code=502, detail=msg) from e

    await session.commit()
    return TagBackfillResponse(**stats)


@router.delete("/api/tags/{tag_id}")
async def remove_tag(
    tag_id: uuid.UUID,
    session: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict[str, bool]:
    await delete_tag(session, user.id, tag_id)
    await session.commit()
    return {"deleted": True}
