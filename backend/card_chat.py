import os

from openai import AsyncOpenAI
from pydantic import BaseModel, Field

from json_util import parse_model_json
from models import Card, Topic


class CardChatResult(BaseModel):
    reply: str = Field(description="Short friendly message to the learner.")
    front: str
    back: str
    memory_hook: str | None = None


class TopicRefineResult(BaseModel):
    reply: str = Field(description="Short friendly message to the learner.")
    description: str
    memory_hook: str | None = None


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


async def chat_with_card(*, topic: Topic, card: Card, message: str) -> CardChatResult:
    """Update a practice card from natural-language feedback."""
    model = os.environ.get("OPENROUTER_MODEL", "anthropic/claude-sonnet-4-5").strip()
    client = _openrouter_client()

    system = (
        "You help a child refine one practice question. "
        "Respond with strict JSON only: "
        '{"reply":"...","front":"...","back":"...","memory_hook":null|string} '
        "No markdown. "
        "reply = one short encouraging sentence about what you changed. "
        "front = question shown to the learner (simple words, ask them to explain). "
        "back = answer guide for checking their explanation. "
        "memory_hook = optional memory trick; null if not needed. "
        "Apply the learner's request to the card. Keep language simple."
    )

    user = "\n\n".join(
        [
            f"Learning topic: {topic.title}",
            f"Topic notes: {topic.description or 'none'}",
            f"Current question: {card.front}",
            f"Current answer guide: {card.back}",
            f"Current memory trick: {card.memory_hook or 'none'}",
            f"Learner request: {message.strip()}",
        ]
    )

    completion = await client.chat.completions.create(
        model=model,
        messages=[
            {"role": "system", "content": system},
            {"role": "user", "content": user},
        ],
        response_format={"type": "json_object"},
        temperature=0.35,
    )
    raw = completion.choices[0].message.content
    if not raw:
        raise RuntimeError("empty model response")

    return CardChatResult.model_validate(parse_model_json(raw))


async def refine_topic_explanation(
    *, topic: Topic, card: Card | None, message: str
) -> TopicRefineResult:
    """Refine the topic explanation without changing practice questions."""
    model = os.environ.get("OPENROUTER_MODEL", "anthropic/claude-sonnet-4-5").strip()
    client = _openrouter_client()

    system = (
        "You refine a learning explanation for a child. "
        "Respond with strict JSON only: "
        '{"reply":"...","description":"...","memory_hook":null|string} '
        "No markdown. "
        "reply = one short encouraging sentence about what you changed. "
        "description = the updated plain-language explanation (1-3 sentences). "
        "memory_hook = optional memory trick; null if unchanged or not needed. "
        "Apply the learner's request. Keep language simple. "
        "Do NOT change or invent practice questions."
    )

    user = "\n\n".join(
        [
            f"Learning topic: {topic.title}",
            f"Current explanation: {topic.description or 'none'}",
            f"Current memory trick: {card.memory_hook if card else 'none'}",
            f"Learner request: {message.strip()}",
        ]
    )

    completion = await client.chat.completions.create(
        model=model,
        messages=[
            {"role": "system", "content": system},
            {"role": "user", "content": user},
        ],
        response_format={"type": "json_object"},
        temperature=0.35,
    )
    raw = completion.choices[0].message.content
    if not raw:
        raise RuntimeError("empty model response")

    return TopicRefineResult.model_validate(parse_model_json(raw))
