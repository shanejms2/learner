from datetime import datetime, timedelta, timezone
from decimal import Decimal


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def apply_review_for_level(
    level: str,
    *,
    ease_factor: Decimal,
    interval_days: int,
    has_misconception: bool = False,
) -> tuple[Decimal, int, datetime]:
    """Schedule next review from Feynman understanding level."""
    now = utcnow()
    ef = float(ease_factor)

    if level == "excellent":
        if interval_days <= 0:
            new_interval = 4
        else:
            new_interval = max(4, int(round(interval_days * ef * 1.4)))
        new_ef = min(3.0, ef + 0.15)
        return (
            Decimal(str(round(new_ef, 2))),
            new_interval,
            now + timedelta(days=new_interval),
        )

    if level == "strong":
        return apply_review(
            correct=True, ease_factor=ease_factor, interval_days=interval_days
        )

    if level == "partial":
        new_ef = max(1.8, ef - (0.12 if has_misconception else 0.05))
        new_interval = 1 if has_misconception else 2
        return (
            Decimal(str(round(new_ef, 2))),
            new_interval,
            now + timedelta(days=new_interval),
        )

    if level == "weak":
        new_ef = max(1.4, ef - 0.2)
        return Decimal(str(round(new_ef, 2))), 1, now + timedelta(days=1)

    # incorrect — immediate relearning
    new_ef = max(1.3, ef - 0.25)
    return Decimal(str(round(new_ef, 2))), 0, now


def apply_review(
    *, correct: bool, ease_factor: Decimal, interval_days: int
) -> tuple[Decimal, int, datetime]:
    """Simplified SM-2 style update: ease factor and interval in days."""
    ef = float(ease_factor)
    now = utcnow()
    if correct:
        if interval_days <= 0:
            new_interval = 1
        else:
            new_interval = max(1, int(round(interval_days * ef)))
        new_ef = min(3.0, ef + 0.1)
        next_at = now + timedelta(days=new_interval)
        return Decimal(str(round(new_ef, 2))), new_interval, next_at

    new_interval = 1
    new_ef = max(1.3, ef - 0.2)
    next_at = now + timedelta(days=1)
    return Decimal(str(round(new_ef, 2))), new_interval, next_at


def initial_schedule() -> tuple[Decimal, int, datetime]:
    now = utcnow()
    return Decimal("2.50"), 0, now
