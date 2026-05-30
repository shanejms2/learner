"""Simple in-memory rate limiting for auth endpoints."""

import time
from collections import defaultdict

_buckets: dict[str, list[float]] = defaultdict(list)


def check_rate_limit(key: str, *, limit: int, window_seconds: int) -> bool:
    """Return True if allowed, False if rate limited."""
    now = time.time()
    cutoff = now - window_seconds
    hits = _buckets[key]
    _buckets[key] = [t for t in hits if t > cutoff]
    if len(_buckets[key]) >= limit:
        return False
    _buckets[key].append(now)
    return True
