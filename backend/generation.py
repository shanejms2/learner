import json
import os
from uuid import UUID

from openai import AsyncOpenAI
from sqlalchemy.ext.asyncio import AsyncSession

from json_util import normalize_generated_cards, parse_model_json
from models import Card, CardSchedule, Topic
from schemas import GeneratedCard, GeneratedCardsPayload
from sm2 import initial_schedule


def _system_prompt(card_type: str) -> str:
    base = (
        "You generate learning cards for children as strict JSON only. "
        'Respond with a single JSON object: {"cards":[{"front":"...","back":"...",'
        '"memory_hook": null}]} '
        "front = the question shown to the learner. Use simple, friendly language. "
        "Avoid technical words like prompt, reference, rubric, cloze, grading, or spaced repetition. "
        "Ask the learner to say the answer in their own words. "
        "back = the answer guide used by the app to check the learner's answer. "
        "memory_hook is optional, mainly for word memory tricks; use null if not applicable. "
        "If a memory trick uses another word, language, root, or pun, explain it inside the trick. "
        "Do not assume the learner already knows words like amor, aqua, bio, etc. "
        "No markdown fences, no commentary."
    )
    if card_type == "concept":
        return (
            base
            + " For an idea: front starts with 'Tell' or 'How would you explain' "
            "and asks about one clear idea. back is a short answer guide covering key points."
        )
    if card_type == "vocabulary":
        return (
            base
            + " For a word: front asks 'What does <word> mean here?' using a short sentence. "
            "back gives the meaning, an easy example, and a memory trick when useful."
        )
    if card_type == "cloze":
        return (
            base
            + " For a blank: front shows a sentence with ___ and asks what word fits and why. "
            "back gives the full sentence and a short reason."
        )
    return base


def _user_prompt(topic: Topic, context: str | None, count: int) -> str:
    parts = [
        f"Topic title: {topic.title}",
        f"Card type: {topic.card_type}",
        f"Generate exactly {count} cards.",
    ]
    if topic.description:
        parts.append(f"Topic description: {topic.description}")
    if context:
        parts.append(f"Additional context or source material:\n{context}")
    return "\n".join(parts)


def _parse_cards_payload(raw: str, *, count: int) -> list[GeneratedCard]:
    parsed = parse_model_json(raw)
    normalized = normalize_generated_cards(parsed)
    if not normalized:
        raise ValueError("no valid cards in model response")
    payload = GeneratedCardsPayload.model_validate({"cards": normalized})
    if not payload.cards:
        raise ValueError("model returned no cards")
    return payload.cards[:count]


async def generate_cards_for_topic(
    *,
    topic: Topic,
    context: str | None,
    count: int,
) -> list[GeneratedCard]:
    api_key = os.environ.get("OPENROUTER_API_KEY", "").strip()
    if not api_key:
        raise RuntimeError("OPENROUTER_API_KEY is not set")

    model = os.environ.get("OPENROUTER_MODEL", "anthropic/claude-sonnet-4-5").strip()

    client = AsyncOpenAI(
        base_url="https://openrouter.ai/api/v1",
        api_key=api_key,
        default_headers={
            "HTTP-Referer": os.environ.get("OPENROUTER_HTTP_REFERER", "https://learner.local"),
            "X-Title": "Learner",
        },
    )

    system = _system_prompt(topic.card_type)
    user = _user_prompt(topic, context, count)
    last_error: Exception | None = None

    for attempt in range(2):
        temperature = 0.25 if attempt else 0.4
        if attempt:
            user = (
                user
                + "\n\nImportant: return {\"cards\":[{\"front\":\"...\",\"back\":\"...\","
                '"memory_hook":null}]} with front and back on every card. '
                "Do not nest another cards array inside a card."
            )

        completion = await client.chat.completions.create(
            model=model,
            messages=[
                {"role": "system", "content": system},
                {"role": "user", "content": user},
            ],
            response_format={"type": "json_object"},
            temperature=temperature,
        )
        raw = completion.choices[0].message.content
        if not raw:
            last_error = RuntimeError("empty model response")
            continue

        try:
            return _parse_cards_payload(raw, count=count)
        except (json.JSONDecodeError, ValueError) as e:
            last_error = e
            continue

    if last_error is None:
        raise RuntimeError("card generation failed")
    if isinstance(last_error, json.JSONDecodeError):
        raise RuntimeError(f"invalid JSON from model: {last_error}") from last_error
    raise RuntimeError(f"invalid cards from model: {last_error}") from last_error


async def persist_generated_cards(
    session: AsyncSession,
    topic_id: UUID,
    items: list[GeneratedCard],
) -> int:
    ease, interval, next_at = initial_schedule()
    n = 0
    for item in items:
        card = Card(
            topic_id=topic_id,
            front=item.front.strip(),
            back=item.back.strip(),
            memory_hook=(
            item.memory_hook.strip()
            if item.memory_hook and item.memory_hook.strip()
            else None
        ),
        )
        session.add(card)
        await session.flush()
        session.add(
            CardSchedule(
                card_id=card.id,
                ease_factor=ease,
                interval_days=interval,
                next_review_at=next_at,
            )
        )
        n += 1
    await session.commit()
    return n
