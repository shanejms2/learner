import json
import os
from typing import Literal

from openai import AsyncOpenAI
from pydantic import BaseModel, Field

from json_util import parse_model_json
from models import Card, Topic

UnderstandingLevel = Literal[
    "excellent", "strong", "partial", "weak", "incorrect"
]

LEVEL_SCORE_HINTS: dict[UnderstandingLevel, tuple[int, int]] = {
    "excellent": (9, 10),
    "strong": (7, 8),
    "partial": (5, 6),
    "weak": (3, 4),
    "incorrect": (0, 2),
}


class GradeResult(BaseModel):
    passed: bool
    score: int = Field(ge=0, le=10)
    understanding_level: UnderstandingLevel
    gaps: list[str] = []
    feedback: str
    score_reason: str | None = None
    follow_up_question: str | None = None


class FollowUpGradeResult(BaseModel):
    feedback: str


class PracticeHintResult(BaseModel):
    hint: str


HINT_SCORE_PENALTY = 2

# Scheduling uses a lower understanding tier when a clue was used.
SCHEDULE_LEVEL_WITH_HINT: dict[UnderstandingLevel, UnderstandingLevel] = {
    "excellent": "strong",
    "strong": "partial",
    "partial": "partial",
    "weak": "weak",
    "incorrect": "incorrect",
}


def _system_prompt(card_type: str) -> str:
    return (
        "You are an AI evaluator and learning coach in a Feynman-technique spaced "
        "repetition app.\n\n"
        "This is NOT an exam. NOT semantic similarity checking. NOT strict grading.\n\n"
        "Purpose: strengthen understanding, improve long-term recall, reinforce mental "
        "models, encourage explainability, build confidence, deepen mastery.\n\n"
        "The learner answers in their own words. Evaluate conceptual understanding and "
        "memory strength — not completeness alone.\n\n"
        "PRIORITIZE: understanding, explainability, reconstruction ability, transfer, "
        "clarity, mental model integrity.\n"
        "DO NOT PRIORITIZE: encyclopedic completeness, exact phrasing, keyword matching, "
        "trivia recall, exhaustive detail.\n\n"
        "A concise but correct explanation should score highly.\n\n"
        "DISTINGUISH:\n"
        "1. Core understanding\n"
        "2. Missing nuance/depth (etymology, pronunciation, examples, edge cases)\n"
        "3. Misconceptions (broken mental models)\n\n"
        "Missing supporting detail is NOT misunderstanding. Do NOT penalize heavily "
        "when the core concept is correct.\n\n"
        "EXAMPLE — Question: What does touché mean?\n"
        "Answer: 'It's used to acknowledge a clever point someone made.'\n"
        "→ STRONG (even without French origin, pronunciation, or fencing history).\n\n"
        "Evaluate internally across: core understanding, accuracy, clarity, depth/mastery, "
        "misconceptions, retrieval fluency, teachability, compression quality.\n\n"
        "REWARD: natural language, simplification, analogies, reconstruction, intuitive "
        "explanations, practical understanding.\n"
        "DO NOT over-reward: verbose textbook phrasing, memorized definitions without "
        "demonstrated understanding.\n\n"
        "LEVELS (pick exactly one):\n"
        "- excellent: deep, nuanced, reconstructive\n"
        "- strong: core idea clearly correct; supporting detail may be missing\n"
        "- partial: some understanding; important conceptual gaps remain\n"
        "- weak: major confusion or fragmented understanding\n"
        "- incorrect: fundamental misunderstanding\n\n"
        "Misconceptions matter far more than omitted detail.\n\n"
        "GAPS: only conceptual errors or missing CORE ideas — never trivia omissions. "
        "Leave gaps[] empty when core is correct but depth is missing.\n\n"
        "FEEDBACK (always in this order):\n"
        "1. Validate what they understood correctly\n"
        "2. Gently note missing depth if useful\n"
        "3. Reinforce confidence\n"
        "Tone: calm, intelligent, supportive, human, collaborative. Never robotic, "
        "never 'the learner failed to mention', never 'incomplete answer'.\n\n"
        "FOLLOW-UP QUESTION (optional, rare):\n"
        "Set follow_up_question to ONE short, curiosity-driven question ONLY when it would "
        "meaningfully strengthen understanding — e.g. shallow-but-correct, transfer unclear, "
        "possible misconception, foundational concept, answer feels memorized not internalized.\n"
        "Use null when: excellent/deep answer, learner struggling badly (weak/incorrect), "
        "trivial concept, or interruption would hurt flow.\n"
        "Follow-ups test transfer/application/flexibility — NOT trivia ('French origin?').\n"
        "Tone: collaborative, optional ('Can you think of…', 'How is this different from…').\n\n"
        "score is an internal 0-10 mapping for scheduling only — not shown as exam grade.\n\n"
        "Respond with strict JSON only:\n"
        '{"passed":bool,"score":0-10,"understanding_level":"excellent"|"strong"|'
        '"partial"|"weak"|"incorrect","gaps":["..."],"feedback":"...",'
        '"score_reason":"one short sentence explaining this score",'
        '"follow_up_question":null|"one optional question"}\n'
        "No markdown fences.\n"
        + _card_type_hint(card_type)
    )


def _card_type_hint(card_type: str) -> str:
    if card_type == "concept":
        return "Card type concept: did they explain the main idea in plain language?"
    if card_type == "vocabulary":
        return (
            "Card type vocabulary: meaning and usage matter; etymology/pronunciation "
            "are optional depth."
        )
    if card_type == "cloze":
        return "Card type cloze: why the word fits and sentence sense matter."
    return ""


def _user_prompt(
    *,
    topic: Topic,
    card: Card,
    learner_text: str,
) -> str:
    parts = [
        f"Topic: {topic.title}",
        f"Card type: {topic.card_type}",
        f"Question shown to learner: {card.front}",
        f"Reference answer (guide only — do NOT require match): {card.back}",
    ]
    if card.memory_hook:
        parts.append(f"Optional memory hook in reference: {card.memory_hook}")
    if topic.description:
        parts.append(f"Topic description: {topic.description}")
    parts.append(f"Learner explanation:\n{learner_text}")
    return "\n\n".join(parts)


def normalize_grade(grade: GradeResult) -> GradeResult:
    """Align passed, score, gaps, and follow-ups with understanding level."""
    level = grade.understanding_level

    if level in ("excellent", "strong"):
        grade.passed = True
        lo, hi = LEVEL_SCORE_HINTS[level]
        if grade.score < lo:
            grade.score = lo
        if level == "strong":
            grade.gaps = []
            if grade.score > hi:
                grade.score = hi
        if level == "excellent":
            grade.follow_up_question = None
    elif level == "partial":
        grade.passed = False
        lo, hi = LEVEL_SCORE_HINTS[level]
        grade.score = max(lo, min(hi, grade.score))
    else:
        grade.passed = False
        lo, hi = LEVEL_SCORE_HINTS[level]
        if grade.score > hi:
            grade.score = hi
        grade.follow_up_question = None

    if level in ("weak", "incorrect"):
        grade.follow_up_question = None

    grade.feedback = grade.feedback.strip()
    grade.gaps = [g.strip() for g in grade.gaps if g.strip()]

    follow = (grade.follow_up_question or "").strip()
    grade.follow_up_question = follow if follow else None
    reason = (grade.score_reason or "").strip()
    if not reason:
        if grade.score >= 9:
            reason = "Clear and complete explanation with strong depth."
        elif grade.score >= 7:
            reason = "Core idea is correct, with room to add depth or application."
        elif grade.score >= 5:
            reason = "Some understanding is present, but key parts are still missing."
        else:
            reason = "Major confusion is present and the core idea needs rebuilding."
    grade.score_reason = reason

    return grade


async def grade_explanation(
    *,
    topic: Topic,
    card: Card,
    learner_text: str,
) -> GradeResult:
    api_key = os.environ.get("OPENROUTER_API_KEY", "").strip()
    if not api_key:
        raise RuntimeError("OPENROUTER_API_KEY is not set")

    model = os.environ.get("OPENROUTER_MODEL", "anthropic/claude-sonnet-4-5").strip()

    client = AsyncOpenAI(
        base_url="https://openrouter.ai/api/v1",
        api_key=api_key,
        default_headers={
            "HTTP-Referer": os.environ.get(
                "OPENROUTER_HTTP_REFERER", "https://learner.local"
            ),
            "X-Title": "Learner",
        },
    )

    completion = await client.chat.completions.create(
        model=model,
        messages=[
            {"role": "system", "content": _system_prompt(topic.card_type)},
            {
                "role": "user",
                "content": _user_prompt(
                    topic=topic,
                    card=card,
                    learner_text=learner_text,
                ),
            },
        ],
        response_format={"type": "json_object"},
        temperature=0.25,
    )
    raw = completion.choices[0].message.content
    if not raw:
        raise RuntimeError("empty model response")

    try:
        grade = GradeResult.model_validate(parse_model_json(raw))
    except (json.JSONDecodeError, ValueError) as e:
        raise RuntimeError(f"invalid JSON from grader: {e}") from e

    return normalize_grade(grade)


def schedule_level_for_grade(
    grade: GradeResult, *, used_hint: bool
) -> UnderstandingLevel:
    if not used_hint:
        return grade.understanding_level
    return SCHEDULE_LEVEL_WITH_HINT[grade.understanding_level]


def apply_hint_score_penalty(grade: GradeResult) -> GradeResult:
    """Lower mastery score after grading when the learner used a clue."""
    grade.score = max(0, grade.score - HINT_SCORE_PENALTY)
    return grade


async def generate_practice_hint(*, topic: Topic, card: Card) -> PracticeHintResult:
    """One nudge toward the idea — never the full answer."""
    api_key = os.environ.get("OPENROUTER_API_KEY", "").strip()
    if not api_key:
        raise RuntimeError("OPENROUTER_API_KEY is not set")

    model = os.environ.get("OPENROUTER_MODEL", "anthropic/claude-sonnet-4-5").strip()

    client = AsyncOpenAI(
        base_url="https://openrouter.ai/api/v1",
        api_key=api_key,
        default_headers={
            "HTTP-Referer": os.environ.get(
                "OPENROUTER_HTTP_REFERER", "https://learner.local"
            ),
            "X-Title": "Learner",
        },
    )

    system = (
        "You are a calm tutor in a Feynman learning app.\n"
        "The learner is stuck on a practice question and asked for a CLUE.\n\n"
        "Rules:\n"
        "- Give ONE short nudge (1–2 sentences max).\n"
        "- Point toward how to think — do NOT state the full answer.\n"
        "- No quoting the reference answer verbatim.\n"
        "- No bullet lists. Warm, curious tone.\n"
        "- A clue might be an analogy, a question to consider, or what to compare.\n\n"
        'Respond with strict JSON only: {"hint":"..."}\n'
        "No markdown fences."
    )

    user = (
        f"Topic: {topic.title}\n"
        f"Card type: {topic.card_type}\n"
        f"Question: {card.front}\n"
        f"Reference (for your eyes only — do not reveal): {card.back}"
    )
    if card.memory_hook:
        user += f"\nMemory hook (do not quote): {card.memory_hook}"

    completion = await client.chat.completions.create(
        model=model,
        messages=[
            {"role": "system", "content": system},
            {"role": "user", "content": user},
        ],
        response_format={"type": "json_object"},
        temperature=0.4,
    )
    raw = completion.choices[0].message.content
    if not raw:
        raise RuntimeError("empty model response")

    try:
        result = PracticeHintResult.model_validate(parse_model_json(raw))
    except (json.JSONDecodeError, ValueError) as e:
        raise RuntimeError(f"invalid JSON from hint generator: {e}") from e

    hint = result.hint.strip()
    if not hint:
        raise RuntimeError("empty hint from model")
    return PracticeHintResult(hint=hint)


async def grade_follow_up(
    *,
    topic: Topic,
    card: Card,
    follow_up_question: str,
    original_answer: str,
    learner_text: str,
) -> FollowUpGradeResult:
    """Lightweight reflection on an optional follow-up — no scoring or scheduling."""
    api_key = os.environ.get("OPENROUTER_API_KEY", "").strip()
    if not api_key:
        raise RuntimeError("OPENROUTER_API_KEY is not set")

    model = os.environ.get("OPENROUTER_MODEL", "anthropic/claude-sonnet-4-5").strip()

    client = AsyncOpenAI(
        base_url="https://openrouter.ai/api/v1",
        api_key=api_key,
        default_headers={
            "HTTP-Referer": os.environ.get(
                "OPENROUTER_HTTP_REFERER", "https://learner.local"
            ),
            "X-Title": "Learner",
        },
    )

    system = (
        "You are a calm learning coach in a Feynman-technique app.\n"
        "The learner already answered the main question. They optionally responded "
        "to a follow-up that tests transfer or application.\n\n"
        "This is NOT graded. It does not affect their review schedule.\n"
        "Respond with 1–3 short sentences: validate what they got right, gently "
        "extend if useful, keep tone warm and collaborative.\n"
        "No pass/fail, no scores, no bullet lists.\n\n"
        'Respond with strict JSON only: {"feedback":"..."}\n'
        "No markdown fences."
    )

    user = (
        f"Topic: {topic.title}\n"
        f"Main question: {card.front}\n"
        f"Their main answer: {original_answer}\n\n"
        f"Follow-up question: {follow_up_question}\n"
        f"Their follow-up response:\n{learner_text}"
    )

    completion = await client.chat.completions.create(
        model=model,
        messages=[
            {"role": "system", "content": system},
            {"role": "user", "content": user},
        ],
        response_format={"type": "json_object"},
        temperature=0.3,
    )
    raw = completion.choices[0].message.content
    if not raw:
        raise RuntimeError("empty model response")

    try:
        parsed = FollowUpGradeResult.model_validate(parse_model_json(raw))
    except (json.JSONDecodeError, ValueError) as e:
        raise RuntimeError(f"invalid JSON from follow-up grader: {e}") from e

    parsed.feedback = parsed.feedback.strip()
    if not parsed.feedback:
        raise RuntimeError("empty follow-up feedback")

    return parsed
