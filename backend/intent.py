import os
import re
from typing import Literal

from openai import AsyncOpenAI
from pydantic import BaseModel, Field

from json_util import parse_model_json
from tag_ai import _catalog_prompt, align_suggested_tags
from tag_util import sanitize_tag_names

CardTypeLiteral = Literal["concept", "vocabulary", "cloze"]

_MULTI_CARD_PATTERNS = (
    re.compile(r"\b\d+\s+(words?|terms?|questions?|cards?|items?|phrases?|ideas?)\b"),
    re.compile(
        r"\b(several|multiple|many|few|some|various|list of|set of|collection of)\b"
    ),
    re.compile(r"\b(top|first|last)\s+\d+\b"),
    re.compile(r"\b\d+\s+(french|spanish|german|english|travel|math)\b", re.I),
    re.compile(r"\b(words|terms|questions|cards|phrases)\s+(about|for|on|in)\b"),
)


def wants_multiple_cards(user_input: str) -> bool:
    """True only when the learner clearly asked for more than one practice question."""
    text = user_input.strip().lower()
    if not text:
        return False
    return any(p.search(text) for p in _MULTI_CARD_PATTERNS)


def resolve_card_count(user_input: str, ai_count: int) -> int:
    """Default one question per deck; allow batches only when the user asked for them."""
    if wants_multiple_cards(user_input):
        return min(max(int(ai_count), 1), 5)
    return 1


class LearningIntent(BaseModel):
    title: str = Field(min_length=1, max_length=500)
    description: str | None = None
    card_type: CardTypeLiteral
    card_count: int = Field(ge=1, le=5, default=1)
    generation_context: str = Field(
        description="Notes passed to the card generator about what to create."
    )
    tags: list[str] = Field(
        default_factory=list,
        max_length=3,
        description="1-3 short labels to organize this deck (e.g. French, productivity).",
    )


def _openrouter_client() -> AsyncOpenAI:
    api_key = os.environ.get("OPENROUTER_API_KEY", "").strip()
    if not api_key:
        raise RuntimeError("OPENROUTER_API_KEY is not set")
    return AsyncOpenAI(
        base_url="https://openrouter.ai/api/v1",
        api_key=api_key,
        default_headers={
            "HTTP-Referer": os.environ.get(
                "OPENROUTER_HTTP_REFERER", "https://learner.local"
            ),
            "X-Title": "Learner",
        },
    )


async def interpret_learning_intent(
    user_input: str,
    *,
    existing_tag_names: list[str] | None = None,
) -> LearningIntent:
    """Infer topic shape and card count from natural language."""
    catalog = existing_tag_names or []
    model = os.environ.get("OPENROUTER_MODEL", "anthropic/claude-sonnet-4-5").strip()
    client = _openrouter_client()

    system = (
        "You interpret what a learner wants to study. Respond with strict JSON only: "
        '{"title":"...","description":null|string,"card_type":"concept"|"vocabulary"|"cloze",'
        '"card_count":1-5,"generation_context":"...","tags":["..."]} '
        "tags = 1 to 3 short folder labels (1-2 words each) for browsing decks "
        "(subject, language, domain — e.g. French, APIs, psychology). "
        f"{_catalog_prompt(catalog)} "
        "No markdown. "
        "title = short label for their list (use their words when possible). "
        "description = always write 1-2 simple sentences explaining what this means "
        "for the learner (like a dictionary in plain English). Never leave null. "
        "card_type rules: "
        "vocabulary = single word/phrase, meanings, usage, pronunciation hints. "
        "concept = how/why ideas work, explanations, processes, topics. "
        "cloze = memorizing exact wording, quotes, formulas, fill-in-the-blank. "
        "card_count: DEFAULT 1. Almost always return 1. "
        "Return 2-5 ONLY when the user explicitly asks for multiple items "
        "(e.g. '5 French travel words', 'several idioms', 'a list of formulas'). "
        "One topic, one word, one idea, one process = card_count 1. "
        "generation_context = instructions for another AI to write practice card(s); "
        "when card_count is 1, say to generate exactly ONE question."
    )

    completion = await client.chat.completions.create(
        model=model,
        messages=[
            {"role": "system", "content": system},
            {"role": "user", "content": user_input.strip()},
        ],
        response_format={"type": "json_object"},
        temperature=0.2,
    )
    raw = completion.choices[0].message.content
    if not raw:
        raise RuntimeError("empty model response")

    intent = LearningIntent.model_validate(parse_model_json(raw))
    if not intent.generation_context.strip():
        intent.generation_context = user_input.strip()
    intent.tags = align_suggested_tags(sanitize_tag_names(intent.tags), catalog)
    intent.card_count = resolve_card_count(user_input, intent.card_count)
    if intent.card_count == 1 and "exactly one" not in intent.generation_context.lower():
        intent.generation_context = (
            f"Generate exactly one practice question.\n{intent.generation_context}"
        )
    return intent
