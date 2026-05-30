import json
import re
from typing import Any


def _strip_json_fences(text: str) -> str:
    text = text.strip()
    if text.startswith("```"):
        text = re.sub(r"^```(?:json)?\s*", "", text, count=1, flags=re.IGNORECASE)
        text = re.sub(r"\s*```\s*$", "", text)
    return text.strip()


def parse_model_json(raw: str) -> dict:
    """Parse JSON from an LLM response, tolerating fences and trailing prose."""
    text = _strip_json_fences(raw)
    decoder = json.JSONDecoder()

    try:
        obj, _ = decoder.raw_decode(text)
        if isinstance(obj, dict):
            return obj
    except json.JSONDecodeError:
        pass

    # Some models wrap JSON in prose or emit multiple objects; scan for the first object.
    for i, ch in enumerate(text):
        if ch != "{":
            continue
        try:
            obj, _ = decoder.raw_decode(text[i:])
            if isinstance(obj, dict):
                return obj
        except json.JSONDecodeError:
            continue

    parsed = json.loads(text)
    if not isinstance(parsed, dict):
        raise json.JSONDecodeError("Expected a JSON object", text, 0)
    return parsed


def normalize_generated_cards(data: Any) -> list[dict[str, Any]]:
    """Flatten common LLM mistakes into a list of {front, back, memory_hook} dicts."""
    if isinstance(data, list):
        raw_items = data
    elif isinstance(data, dict):
        raw_items = data.get("cards", [])
    else:
        return []

    if not isinstance(raw_items, list):
        return []

    out: list[dict[str, Any]] = []
    for item in raw_items:
        if not isinstance(item, dict):
            continue

        # Some models nest {"cards": [{front, back}]} as a single array element.
        nested = item.get("cards")
        if isinstance(nested, list):
            for sub in nested:
                if isinstance(sub, dict):
                    out.append(sub)
            continue

        front = item.get("front")
        back = item.get("back")
        if isinstance(front, str) and isinstance(back, str) and front.strip() and back.strip():
            out.append(item)

    return out
