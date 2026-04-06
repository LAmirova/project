from __future__ import annotations

import asyncio
from typing import Optional

import redis.asyncio as redis


class RateLimiter:
    def __init__(self, redis_url: str):
        self._redis = redis.from_url(redis_url, decode_responses=True)

    async def check(self, key: str, max_attempts: int, ttl_seconds: int) -> None:
        """Raise RuntimeError if attempts exceed limit; otherwise increment with TTL."""
        attempts = await self._redis.get(key)
        if attempts and int(attempts) >= max_attempts:
            raise RuntimeError(ttl_seconds)
        # atomically INCR and set TTL if new
        pipe = self._redis.pipeline()
        pipe.incr(key)
        pipe.expire(key, ttl_seconds)
        await pipe.execute()

    @property
    def redis(self):
        return self._redis
