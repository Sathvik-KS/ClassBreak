"""Search interpretation router."""

import logging

from fastapi import APIRouter, HTTPException, Request

from app.config import settings
from app.models.common import SearchInterpretRequest, SearchInterpretResponse, SearchInterpretation
from app.rate_limit import limiter
from app.services.ai_provider import get_ai_provider

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/search", tags=["search"])


@router.post("/interpret", response_model=SearchInterpretResponse)
@limiter.limit(settings.rate_limit)
async def interpret_search(request: Request, payload: SearchInterpretRequest):
    """Return 3 interpretations of a search query ranked by relevance to interests."""
    try:
        provider = get_ai_provider()
        raw_items = await provider.interpret_search(
            query=payload.query,
            interests=payload.interests,
        )

        interpretations = []
        for raw in raw_items:
            if not isinstance(raw, dict):
                continue
            title = str(raw.get("title") or "").strip()
            topic = str(raw.get("topic") or "").strip()
            if not title or not topic:
                continue
            interpretations.append(SearchInterpretation(
                title=title,
                description=str(raw.get("description") or "").strip(),
                topic=topic,
                domain=str(raw.get("domain") or "general").strip(),
            ))

        return SearchInterpretResponse(interpretations=interpretations[:3])

    except Exception:
        logger.exception("Search interpretation failed")
        raise HTTPException(status_code=502, detail="Search interpretation failed")
