import re
import unicodedata

MAX_TAGS_PER_TOPIC = 3
TAG_NAME_MAX_LENGTH = 40


def normalize_tag_name(name: str) -> str:
    """Lowercase, strip accents, collapse whitespace — for uniqueness checks."""
    s = unicodedata.normalize("NFD", name.strip())
    s = "".join(c for c in s if unicodedata.category(c) != "Mn")
    s = re.sub(r"\s+", " ", s).strip().lower()
    return s[:TAG_NAME_MAX_LENGTH]


def display_tag_name(name: str) -> str:
    """Human-facing label stored in the database."""
    s = re.sub(r"\s+", " ", name.strip())
    if not s:
        return s
    if len(s) <= TAG_NAME_MAX_LENGTH:
        return s
    return s[:TAG_NAME_MAX_LENGTH].rstrip()


def sanitize_tag_names(raw: list[str]) -> list[str]:
    """Dedupe by normalized form, preserve order, cap at MAX_TAGS_PER_TOPIC."""
    seen: set[str] = set()
    out: list[str] = []
    for item in raw:
        if not isinstance(item, str):
            continue
        display = display_tag_name(item)
        if not display:
            continue
        key = normalize_tag_name(display)
        if not key or key in seen:
            continue
        seen.add(key)
        out.append(display)
        if len(out) >= MAX_TAGS_PER_TOPIC:
            break
    return out
