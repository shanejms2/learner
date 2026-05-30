"""Heuristic semantic matching so labels like French / french / French language reuse one tag."""

from __future__ import annotations

from difflib import SequenceMatcher

from tag_util import normalize_tag_name

# Minimum similarity to treat two labels as the same tag.
_SEMANTIC_THRESHOLD = 0.82
# Shorter label must be at least this many chars for substring matching.
_MIN_SUBSTRING_LEN = 3


def _token_jaccard(a: str, b: str) -> float:
    ta = set(a.split())
    tb = set(b.split())
    if not ta or not tb:
        return 0.0
    return len(ta & tb) / len(ta | tb)


def similarity_score(normalized_a: str, normalized_b: str) -> float:
    if not normalized_a or not normalized_b:
        return 0.0
    if normalized_a == normalized_b:
        return 1.0

    score = SequenceMatcher(None, normalized_a, normalized_b).ratio()
    score = max(score, _token_jaccard(normalized_a, normalized_b))

    shorter, longer = (
        (normalized_a, normalized_b)
        if len(normalized_a) <= len(normalized_b)
        else (normalized_b, normalized_a)
    )
    if len(shorter) >= _MIN_SUBSTRING_LEN and shorter in longer:
        # e.g. "french" in "french language"
        score = max(score, 0.88)

    return score


def find_semantic_match(
    suggested_name: str,
    existing: list[tuple[str, str]],
) -> str | None:
    """
    Match a suggested label to an existing tag.
    existing: list of (normalized_name, display_name).
    Returns display_name of best match, or None.
    """
    norm = normalize_tag_name(suggested_name)
    if not norm:
        return None

    best_display: str | None = None
    best_score = 0.0

    for enorm, display in existing:
        if enorm == norm:
            return display
        score = similarity_score(norm, enorm)
        if score > best_score:
            best_score = score
            best_display = display

    if best_score >= _SEMANTIC_THRESHOLD and best_display is not None:
        return best_display
    return None


def resolve_names_against_catalog(
    suggested_names: list[str],
    existing: list[tuple[str, str]],
) -> list[str]:
    """Map suggested display names onto existing catalog labels where semantically equal."""
    catalog = list(existing)
    resolved: list[str] = []
    seen_normalized: set[str] = set()

    for name in suggested_names:
        match = find_semantic_match(name, catalog)
        chosen = match if match is not None else name.strip()
        if not chosen:
            continue
        key = normalize_tag_name(chosen)
        if not key or key in seen_normalized:
            continue
        seen_normalized.add(key)
        resolved.append(chosen)
        # New labels join the catalog for subsequent items in the same batch.
        if match is None:
            catalog.append((key, chosen))

    return resolved
