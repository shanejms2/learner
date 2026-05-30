import os

from openai import AsyncOpenAI
from pydantic import BaseModel, Field

from json_util import parse_model_json
from models import Topic
from tag_match import resolve_names_against_catalog
from tag_util import normalize_tag_name, sanitize_tag_names


class TopicTagsPayload(BaseModel):
    tags: list[str] = Field(default_factory=list, max_length=3)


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


def _catalog_prompt(existing_tag_names: list[str]) -> str:
    if not existing_tag_names:
        return "The user has no tags yet — you may invent 1-3 short new labels."
    names = ", ".join(f'"{n}"' for n in existing_tag_names[:80])
    return (
        "The user ALREADY has these tags (reuse when semantically the same; "
        "do NOT create synonyms like French vs French language vs français):\n"
        f"{names}"
    )


def _catalog_pairs(existing_tag_names: list[str]) -> list[tuple[str, str]]:
    return [
        (normalize_tag_name(n), n)
        for n in existing_tag_names
        if normalize_tag_name(n)
    ]


async def suggest_tags_for_topic(
    *,
    topic: Topic,
    existing_tag_names: list[str],
) -> list[str]:
    """Suggest 1-3 tags for an existing deck; prefer the user's tag catalog."""
    model = os.environ.get("OPENROUTER_MODEL", "anthropic/claude-sonnet-4-5").strip()
    client = _openrouter_client()

    system = (
        "You assign short browse labels (tags) to a study deck. "
        'Respond with strict JSON only: {"tags":["..."]} with 1 to 3 tags. '
        "Each tag: 1-2 words, broad subject/domain (e.g. French, psychology, APIs). "
        f"{_catalog_prompt(existing_tag_names)} "
        "When an existing tag fits, output that EXACT spelling from the list. "
        "Only invent a new tag if nothing in the list fits."
    )
    user_parts = [f"Deck title: {topic.title}"]
    if topic.description:
        user_parts.append(f"Description: {topic.description}")
    user_parts.append(f"Card type: {topic.card_type}")

    completion = await client.chat.completions.create(
        model=model,
        messages=[
            {"role": "system", "content": system},
            {"role": "user", "content": "\n".join(user_parts)},
        ],
        response_format={"type": "json_object"},
        temperature=0.15,
    )
    raw = completion.choices[0].message.content
    if not raw:
        raise RuntimeError("empty model response")

    payload = TopicTagsPayload.model_validate(parse_model_json(raw))
    resolved = resolve_names_against_catalog(
        sanitize_tag_names(payload.tags), _catalog_pairs(existing_tag_names)
    )
    return sanitize_tag_names(resolved)


def align_suggested_tags(
    suggested: list[str],
    existing_tag_names: list[str],
) -> list[str]:
    """Heuristic semantic alignment to the user's existing tag catalog."""
    return sanitize_tag_names(
        resolve_names_against_catalog(
            sanitize_tag_names(suggested), _catalog_pairs(existing_tag_names)
        )
    )
