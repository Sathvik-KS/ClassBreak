"""In-memory daily usage tracker for AI token consumption.

Tracks tokens and request counts since midnight UTC. Resets automatically
when the date changes — no persistence, no external dependency. Single-process
only (matches the rate limiter's scope).
"""

from datetime import datetime, timezone
from dataclasses import dataclass, field


@dataclass
class DailyUsage:
    date: str          # YYYY-MM-DD UTC
    requests: int = 0
    prompt_tokens: int = 0
    response_tokens: int = 0

    @property
    def total_tokens(self) -> int:
        return self.prompt_tokens + self.response_tokens


class UsageTracker:
    """Thread-safe-enough for asyncio (single-threaded event loop)."""

    def __init__(self) -> None:
        self._usage = DailyUsage(date=self._today())

    @staticmethod
    def _today() -> str:
        return datetime.now(timezone.utc).strftime("%Y-%m-%d")

    def _ensure_fresh(self) -> None:
        today = self._today()
        if self._usage.date != today:
            self._usage = DailyUsage(date=today)

    def record(self, prompt_tokens: int, response_tokens: int) -> None:
        self._ensure_fresh()
        self._usage.requests += 1
        self._usage.prompt_tokens += prompt_tokens
        self._usage.response_tokens += response_tokens

    def snapshot(self) -> dict:
        self._ensure_fresh()
        u = self._usage
        return {
            "date": u.date,
            "requests_today": u.requests,
            "prompt_tokens_today": u.prompt_tokens,
            "response_tokens_today": u.response_tokens,
            "total_tokens_today": u.total_tokens,
        }


# Module-level singleton — imported by gemini.py and main.py
tracker = UsageTracker()
