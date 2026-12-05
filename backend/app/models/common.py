"""Shared data models used across the application."""

from pydantic import BaseModel, Field


class Reference(BaseModel):
    """A source reference for lesson content."""
    title: str
    url: str
    source_type: str = "wikipedia"  # "wikipedia", "provided", etc.
    extract: str = ""


class ErrorResponse(BaseModel):
    """Standard error response."""
    detail: str


class RecommendationItem(BaseModel):
    """A single next-topic recommendation."""
    title: str
    hook: str       # one-liner explaining why this is the right next step
    topic: str
    domain: str
    difficulty: str = "beginner"
    estimated_minutes: int = 5
    rationale: str  # internal reasoning shown to the user as a subtitle


class RecommendRequest(BaseModel):
    """Request for post-quiz recommendations."""
    topic: str = Field(..., min_length=1, max_length=200)
    domain: str = Field(default="general", max_length=100)
    difficulty: str = Field(default="beginner", pattern=r"^(beginner|intermediate|advanced)$")
    score: float = Field(..., ge=0.0, le=1.0)
    related_topics: list[str] = []
    interests: list[str] = []


class RecommendResponse(BaseModel):
    """Response with next-topic recommendations."""
    recommendations: list[RecommendationItem]


class SearchInterpretation(BaseModel):
    """One interpretation of a search query."""
    title: str
    description: str
    topic: str
    domain: str


class SearchInterpretRequest(BaseModel):
    query: str = Field(..., min_length=1, max_length=200)
    interests: list[str] = []


class SearchInterpretResponse(BaseModel):
    interpretations: list[SearchInterpretation]
