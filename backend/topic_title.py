import unicodedata


def normalize_topic_title(title: str) -> str:
    """Case- and accent-insensitive key for matching topic titles."""
    text = title.strip().lower()
    text = unicodedata.normalize("NFD", text)
    text = "".join(c for c in text if unicodedata.category(c) != "Mn")
    return " ".join(text.split())


def topic_titles_match(a: str, b: str) -> bool:
    return normalize_topic_title(a) == normalize_topic_title(b)
