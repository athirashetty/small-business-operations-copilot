"""Simple in-memory sliding-window rate limiter for sensitive auth endpoints."""
from __future__ import annotations

import threading
import time
from collections import defaultdict, deque

from fastapi import HTTPException, Request

from ..config import get_settings

_LOCK = threading.Lock()
_BUCKETS: dict[str, deque[float]] = defaultdict(deque)


def reset_rate_limiter() -> None:
    with _LOCK:
        _BUCKETS.clear()


def check_rate_limit(request: Request, scope: str, max_requests: int = 30, window_seconds: int = 60) -> None:
    if get_settings().disable_rate_limit:
        return
    client_host = request.client.host if request.client else "unknown"
    key = f"{scope}:{client_host}"
    now = time.monotonic()
    cutoff = now - window_seconds
    with _LOCK:
        bucket = _BUCKETS[key]
        while bucket and bucket[0] < cutoff:
            bucket.popleft()
        if len(bucket) >= max_requests:
            raise HTTPException(
                status_code=429,
                detail="Too many requests. Please wait a moment before trying again.",
            )
        bucket.append(now)
