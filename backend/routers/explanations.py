from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from database import get_db
from deps import get_current_user
from grading import (
    apply_hint_score_penalty,
    generate_practice_hint,
    grade_explanation,
    grade_follow_up,
    schedule_level_for_grade,
)
from models import Card, CardSchedule, Explanation, Topic, User
from topic_access import get_owned_card
from schemas import (
    ExplanationCreate,
    ExplanationResponse,
    FollowUpCreate,
    FollowUpResponse,
    PracticeHintCreate,
    PracticeHintResponse,
    ScheduleSnapshot,
)
from sm2 import apply_review_for_level, initial_schedule

router = APIRouter(tags=["explanations"])


@router.post("/api/explanations", response_model=ExplanationResponse)
async def post_explanation(
    body: ExplanationCreate,
    session: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> ExplanationResponse:
    card, topic = await get_owned_card(session, user, body.card_id)

    try:
        grade = await grade_explanation(
            topic=topic, card=card, learner_text=body.text.strip()
        )
    except RuntimeError as e:
        msg = str(e)
        if "OPENROUTER_API_KEY" in msg:
            raise HTTPException(
                status_code=503, detail="OpenRouter is not configured on the server"
            ) from e
        raise HTTPException(status_code=502, detail=msg) from e

    sched_result = await session.execute(
        select(CardSchedule).where(CardSchedule.card_id == card.id)
    )
    sched = sched_result.scalar_one_or_none()
    if sched is None:
        ease, interval, next_at = initial_schedule()
        sched = CardSchedule(
            card_id=card.id,
            ease_factor=ease,
            interval_days=interval,
            next_review_at=next_at,
        )
        session.add(sched)
        await session.flush()

    mastery_penalty = 0
    if body.used_hint:
        apply_hint_score_penalty(grade)
        mastery_penalty = 2

    sched_level = schedule_level_for_grade(grade, used_hint=body.used_hint)
    has_misconception = bool(grade.gaps) and sched_level in (
        "partial",
        "weak",
        "incorrect",
    )
    new_ef, new_interval, next_at = apply_review_for_level(
        sched_level,
        ease_factor=sched.ease_factor,
        interval_days=sched.interval_days,
        has_misconception=has_misconception,
    )
    sched.ease_factor = new_ef
    sched.interval_days = new_interval
    sched.next_review_at = next_at
    sched.updated_at = datetime.now(timezone.utc)

    explanation = Explanation(
        card_id=card.id,
        text=body.text.strip(),
        passed=grade.passed,
        score=grade.score,
        gaps=grade.gaps,
        feedback=grade.feedback,
        used_hint=body.used_hint,
    )
    session.add(explanation)
    await session.commit()
    await session.refresh(explanation)

    return ExplanationResponse(
        explanation=explanation,
        reference=card.back,
        memory_hook=card.memory_hook,
        score_reason=grade.score_reason,
        follow_up_question=grade.follow_up_question if not body.used_hint else None,
        mastery_penalty=mastery_penalty,
        schedule=ScheduleSnapshot(
            ease_factor=sched.ease_factor,
            interval_days=sched.interval_days,
            next_review_at=sched.next_review_at,
        ),
    )


@router.post("/api/explanations/hint", response_model=PracticeHintResponse)
async def post_practice_hint(
    body: PracticeHintCreate,
    session: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> PracticeHintResponse:
    """Return a small clue — tradeoff applied when the explanation is submitted."""
    card, topic = await get_owned_card(session, user, body.card_id)

    try:
        result = await generate_practice_hint(topic=topic, card=card)
    except RuntimeError as e:
        msg = str(e)
        if "OPENROUTER_API_KEY" in msg:
            raise HTTPException(
                status_code=503, detail="OpenRouter is not configured on the server"
            ) from e
        raise HTTPException(status_code=502, detail=msg) from e

    return PracticeHintResponse(hint=result.hint)


@router.post("/api/explanations/follow-up", response_model=FollowUpResponse)
async def post_follow_up(
    body: FollowUpCreate,
    session: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> FollowUpResponse:
    """Optional reflection — brief feedback only; does not change scheduling."""
    card, topic = await get_owned_card(session, user, body.card_id)

    try:
        result = await grade_follow_up(
            topic=topic,
            card=card,
            follow_up_question=body.follow_up_question.strip(),
            original_answer=body.original_answer.strip(),
            learner_text=body.text.strip(),
        )
    except RuntimeError as e:
        msg = str(e)
        if "OPENROUTER_API_KEY" in msg:
            raise HTTPException(
                status_code=503, detail="OpenRouter is not configured on the server"
            ) from e
        raise HTTPException(status_code=502, detail=msg) from e

    return FollowUpResponse(feedback=result.feedback)
