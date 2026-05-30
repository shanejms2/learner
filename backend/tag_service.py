import uuid

from fastapi import HTTPException
from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from models import Tag, Topic, TopicTag
from tag_match import find_semantic_match, resolve_names_against_catalog
from tag_util import MAX_TAGS_PER_TOPIC, display_tag_name, normalize_tag_name, sanitize_tag_names


class DuplicateTagError(ValueError):
    pass


async def get_user_tag_by_normalized(
    session: AsyncSession, user_id: uuid.UUID, normalized: str
) -> Tag | None:
    result = await session.execute(
        select(Tag).where(Tag.user_id == user_id, Tag.normalized_name == normalized)
    )
    return result.scalar_one_or_none()


async def list_user_tags(session: AsyncSession, user_id: uuid.UUID) -> list[Tag]:
    result = await session.execute(
        select(Tag).where(Tag.user_id == user_id).order_by(Tag.name.asc())
    )
    return list(result.scalars().all())


async def user_tag_catalog(
    session: AsyncSession, user_id: uuid.UUID,
) -> list[tuple[str, str]]:
    return [(t.normalized_name, t.name) for t in await list_user_tags(session, user_id)]


async def get_or_create_tag(
    session: AsyncSession, user_id: uuid.UUID, name: str
) -> Tag:
    display = display_tag_name(name)
    normalized = normalize_tag_name(display)
    if not normalized:
        raise ValueError("Tag name cannot be empty")

    existing = await get_user_tag_by_normalized(session, user_id, normalized)
    if existing is not None:
        return existing

    catalog = await user_tag_catalog(session, user_id)
    matched_display = find_semantic_match(display, catalog)
    if matched_display is not None:
        matched_norm = normalize_tag_name(matched_display)
        existing = await get_user_tag_by_normalized(session, user_id, matched_norm)
        if existing is not None:
            return existing
        display = matched_display
        normalized = matched_norm

    tag = Tag(user_id=user_id, name=display, normalized_name=normalized)
    session.add(tag)
    await session.flush()
    return tag


async def tags_for_topic(session: AsyncSession, topic_id: uuid.UUID) -> list[Tag]:
    result = await session.execute(
        select(Tag)
        .join(TopicTag, TopicTag.tag_id == Tag.id)
        .where(TopicTag.topic_id == topic_id)
        .order_by(Tag.name.asc())
    )
    return list(result.scalars().all())


async def tags_for_topics(
    session: AsyncSession, topic_ids: list[uuid.UUID]
) -> dict[uuid.UUID, list[Tag]]:
    if not topic_ids:
        return {}
    result = await session.execute(
        select(TopicTag.topic_id, Tag)
        .join(Tag, Tag.id == TopicTag.tag_id)
        .where(TopicTag.topic_id.in_(topic_ids))
        .order_by(Tag.name.asc())
    )
    out: dict[uuid.UUID, list[Tag]] = {tid: [] for tid in topic_ids}
    for topic_id, tag in result.all():
        out[topic_id].append(tag)
    return out


async def topic_count_for_tag(session: AsyncSession, tag_id: uuid.UUID) -> int:
    return int(
        await session.scalar(
            select(func.count())
            .select_from(TopicTag)
            .where(TopicTag.tag_id == tag_id)
        )
        or 0
    )


async def replace_topic_tags(
    session: AsyncSession,
    *,
    user_id: uuid.UUID,
    topic_id: uuid.UUID,
    tag_ids: list[uuid.UUID],
) -> list[Tag]:
    if len(tag_ids) > MAX_TAGS_PER_TOPIC:
        raise HTTPException(
            status_code=400,
            detail=f"A deck can have at most {MAX_TAGS_PER_TOPIC} tags",
        )

    unique_ids = list(dict.fromkeys(tag_ids))
    if len(unique_ids) != len(tag_ids):
        raise HTTPException(status_code=400, detail="Duplicate tag ids")

    if unique_ids:
        result = await session.execute(
            select(Tag.id).where(Tag.user_id == user_id, Tag.id.in_(unique_ids))
        )
        found = {row[0] for row in result.all()}
        missing = [tid for tid in unique_ids if tid not in found]
        if missing:
            raise HTTPException(status_code=404, detail="Tag not found")

    await session.execute(delete(TopicTag).where(TopicTag.topic_id == topic_id))
    for tag_id in unique_ids:
        session.add(TopicTag(topic_id=topic_id, tag_id=tag_id))
    await session.flush()
    return await tags_for_topic(session, topic_id)


async def apply_tag_names_to_topic(
    session: AsyncSession,
    *,
    user_id: uuid.UUID,
    topic_id: uuid.UUID,
    names: list[str],
    merge: bool = False,
) -> list[Tag]:
    """Assign up to MAX_TAGS_PER_TOPIC tags from display names (creates tags as needed)."""
    incoming = sanitize_tag_names(names)
    if merge:
        existing = await tags_for_topic(session, topic_id)
        merged_names = [t.name for t in existing]
        for name in incoming:
            if len(merged_names) >= MAX_TAGS_PER_TOPIC:
                break
            key = normalize_tag_name(name)
            if key and key not in {normalize_tag_name(n) for n in merged_names}:
                merged_names.append(name)
        incoming = sanitize_tag_names(merged_names)

    catalog = await user_tag_catalog(session, user_id)
    resolved = resolve_names_against_catalog(incoming, catalog)
    incoming = sanitize_tag_names(resolved)

    tag_ids: list[uuid.UUID] = []
    for name in incoming:
        tag = await get_or_create_tag(session, user_id, name)
        tag_ids.append(tag.id)
    return await replace_topic_tags(
        session, user_id=user_id, topic_id=topic_id, tag_ids=tag_ids
    )


async def rename_tag(
    session: AsyncSession, user_id: uuid.UUID, tag_id: uuid.UUID, new_name: str
) -> Tag:
    result = await session.execute(
        select(Tag).where(Tag.id == tag_id, Tag.user_id == user_id)
    )
    tag = result.scalar_one_or_none()
    if tag is None:
        raise HTTPException(status_code=404, detail="Tag not found")

    display = display_tag_name(new_name)
    normalized = normalize_tag_name(display)
    if not normalized:
        raise HTTPException(status_code=400, detail="Tag name cannot be empty")

    conflict = await get_user_tag_by_normalized(session, user_id, normalized)
    if conflict is not None and conflict.id != tag.id:
        raise HTTPException(
            status_code=409,
            detail=f"A tag named “{conflict.name}” already exists",
        )

    others = [
        (t.normalized_name, t.name)
        for t in await list_user_tags(session, user_id)
        if t.id != tag.id
    ]
    semantic = find_semantic_match(display, others)
    if semantic is not None:
        raise HTTPException(
            status_code=409,
            detail=f"A similar tag already exists: “{semantic}”",
        )

    tag.name = display
    tag.normalized_name = normalized
    await session.flush()
    return tag


async def delete_tag(
    session: AsyncSession, user_id: uuid.UUID, tag_id: uuid.UUID
) -> None:
    result = await session.execute(
        select(Tag).where(Tag.id == tag_id, Tag.user_id == user_id)
    )
    tag = result.scalar_one_or_none()
    if tag is None:
        raise HTTPException(status_code=404, detail="Tag not found")
    await session.delete(tag)


async def untagged_topics(
    session: AsyncSession, user_id: uuid.UUID, limit: int
) -> list[Topic]:
    tagged_ids = select(TopicTag.topic_id).distinct()
    result = await session.execute(
        select(Topic)
        .where(Topic.user_id == user_id, Topic.id.not_in(tagged_ids))
        .order_by(Topic.created_at.desc())
        .limit(limit)
    )
    return list(result.scalars().all())


async def auto_tag_single_topic(
    session: AsyncSession,
    user_id: uuid.UUID,
    topic_id: uuid.UUID,
) -> bool:
    """Suggest and apply tags for one deck. Returns False if AI returned no tags."""
    from tag_ai import suggest_tags_for_topic
    from topic_access import get_owned_topic

    topic = await get_owned_topic(session, user_id, topic_id)
    if await tags_for_topic(session, topic_id):
        return True

    catalog = await list_user_tags(session, user_id)
    existing_names = [t.name for t in catalog]
    names = await suggest_tags_for_topic(
        topic=topic, existing_tag_names=existing_names
    )
    if not names:
        return False
    await apply_tag_names_to_topic(
        session,
        user_id=user_id,
        topic_id=topic.id,
        names=names,
        merge=False,
    )
    return True


async def backfill_tags_for_user(
    session: AsyncSession,
    user_id: uuid.UUID,
    *,
    limit: int = 50,
) -> dict[str, int]:
    """AI-tag decks that have no tags; reuse semantically matching existing tags."""
    topics = await untagged_topics(session, user_id, limit)
    if not topics:
        return {"processed": 0, "tagged": 0, "skipped": 0}

    tagged = 0
    skipped = 0
    for topic in topics:
        try:
            ok = await auto_tag_single_topic(session, user_id, topic.id)
        except RuntimeError:
            skipped += 1
            continue
        if ok:
            tagged += 1
        else:
            skipped += 1

    return {
        "processed": len(topics),
        "tagged": tagged,
        "skipped": skipped,
    }
