"""Post-quiz recommendation router."""

import logging

from fastapi import APIRouter, HTTPException, Request

from app.config import settings
from app.models.common import RecommendRequest, RecommendResponse, RecommendationItem
from app.rate_limit import limiter
from app.services.ai_provider import get_ai_provider

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/recommendations", tags=["recommendations"])


@router.post("/next", response_model=RecommendResponse)
@limiter.limit(settings.rate_limit)
async def recommend_next(request: Request, payload: RecommendRequest):
    """Generate personalised next-topic recommendations based on quiz performance."""
    try:
        provider = get_ai_provider()
        raw_items = await provider.recommend_next(
            topic=payload.topic,
            domain=payload.domain,
            difficulty=payload.difficulty,
            score=payload.score,
            related_topics=payload.related_topics,
            interests=payload.interests,
        )

        recommendations = []
        for raw in raw_items:
            if not isinstance(raw, dict):
                continue
            try:
                recommendations.append(RecommendationItem(
                    title=raw.get("title", ""),
                    hook=raw.get("hook", ""),
                    topic=raw.get("topic", ""),
                    domain=raw.get("domain", "general"),
                    difficulty=raw.get("difficulty", "beginner"),
                    estimated_minutes=int(raw.get("estimated_minutes", 5)),
                    rationale=raw.get("rationale", ""),
                ))
            except Exception:
                continue

        return RecommendResponse(recommendations=recommendations)

    except Exception:
        logger.exception("Failed to generate recommendations")
        raise HTTPException(status_code=502, detail="Recommendations unavailable")
