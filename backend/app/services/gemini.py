"""Google Gemini AI provider implementation."""

import asyncio
import json
import logging
from google import genai
from google.genai import types

from app.config import settings
from app.services.ai_provider import AIProvider
from app.services import prompts
from app.services.usage_tracker import tracker

logger = logging.getLogger(__name__)

MODEL_NAME = "gemini-3.5-flash-lite"


class GeminiProvider(AIProvider):
    """AI provider using Google Gemini API."""

    def __init__(self, api_key: str):
        if not api_key:
            raise ValueError("Gemini API key is required")
        self.client = genai.Client(api_key=api_key)

    async def _generate_json(self, system_prompt: str, user_prompt: str) -> dict:
        """Send a prompt to Gemini and parse the JSON response.

        The SDK call is synchronous, so it runs in a worker thread
        (asyncio.to_thread) to keep the event loop responsive, bounded by
        settings.gemini_timeout so an unreachable provider can't hang a
        request indefinitely.

        max_output_tokens comes from settings.max_response_tokens because
        Gemini thinking tokens count toward the same output budget.
        """
        try:
            response = await asyncio.wait_for(
                asyncio.to_thread(
                    self.client.models.generate_content,
                    model=MODEL_NAME,
                    contents=user_prompt,
                    config=types.GenerateContentConfig(
                        system_instruction=system_prompt,
                        response_mime_type="application/json",
                        max_output_tokens=settings.max_response_tokens,
                        thinking_config=types.ThinkingConfig(
                            thinking_level="low"
                        ),
                    ),
                ),
                timeout=settings.gemini_timeout,
            )
            text = response.text
            if not text:
                raise ValueError("Empty response from Gemini")
            # Record token usage for the health dashboard.
            usage = response.usage_metadata
            if usage:
                tracker.record(
                    prompt_tokens=usage.prompt_token_count or 0,
                    response_tokens=usage.candidates_token_count or 0,
                )
            return json.loads(text)
        except json.JSONDecodeError as e:
            logger.error(f"Failed to parse Gemini JSON response: {e}")
            raise ValueError("AI returned invalid JSON")
        except Exception as e:
            logger.error(f"Gemini API error: {type(e).__name__}: {e}")
            raise

    async def generate_lesson(
        self, topic: str, interests: list[str], depth: str,
        duration_minutes: int, source_context: str, title_hint: str = "",
    ) -> dict:
        title_hint_line = f'Use this exact title for the lesson: "{title_hint}"\n' if title_hint.strip() else ""
        prompt = prompts.LESSON_GENERATION_PROMPT.format(
            topic=topic,
            difficulty=depth,
            duration_minutes=duration_minutes,
            interests=", ".join(interests) if interests else "general knowledge",
            source_context=source_context,
            title_hint_line=title_hint_line,
        )
        return await self._generate_json(prompts.LESSON_SYSTEM_PROMPT, prompt)

    async def generate_feed(
        self, interests: list[str], excluded: list[str],
        history_ids: list[str], count: int,
    ) -> list[dict]:
        prompt = prompts.FEED_GENERATION_PROMPT.format(
            count=count,
            interests=", ".join(interests) if interests else "science, technology, psychology, history",
            excluded=", ".join(excluded) if excluded else "none",
            history_ids=", ".join(history_ids[-20:]) if history_ids else "none",
        )
        result = await self._generate_json(prompts.FEED_SYSTEM_PROMPT, prompt)
        return result.get("items", [])

    async def tutor_chat(
        self, lesson_context: str, conversation_history: str, question: str,
    ) -> dict:
        prompt = prompts.TUTOR_CHAT_PROMPT.format(
            lesson_context=lesson_context or "No specific lesson context provided.",
            conversation_history=conversation_history or "No previous conversation.",
            question=question,
        )
        return await self._generate_json(prompts.TUTOR_SYSTEM_PROMPT, prompt)

    async def generate_quiz(
        self, lesson_content: str, topic: str, difficulty: str, count: int,
    ) -> list[dict]:
        prompt = prompts.QUIZ_GENERATION_PROMPT.format(
            count=count,
            lesson_content=lesson_content[:3000],  # Limit context size
            topic=topic,
            difficulty=difficulty,
        )
        result = await self._generate_json(prompts.QUIZ_SYSTEM_PROMPT, prompt)
        return result.get("questions", [])

    async def evaluate_answer(
        self, question: str, correct_answer: str,
        user_answer: str, question_type: str,
    ) -> dict:
        prompt = prompts.EVALUATE_PROMPT.format(
            question=question,
            correct_answer=correct_answer,
            user_answer=user_answer,
            question_type=question_type,
        )
        return await self._generate_json(prompts.EVALUATE_SYSTEM_PROMPT, prompt)

    async def recommend_next(
        self, topic: str, domain: str, difficulty: str,
        score: float, related_topics: list[str], interests: list[str],
    ) -> list[dict]:
        score_pct = round(score * 100)
        if score_pct < 40:
            score_label = "needs more work"
        elif score_pct < 70:
            score_label = "partial understanding"
        else:
            score_label = "strong understanding"
        prompt = prompts.RECOMMEND_PROMPT.format(
            topic=topic,
            domain=domain,
            difficulty=difficulty,
            score_pct=score_pct,
            score_label=score_label,
            interests=", ".join(interests) if interests else "general knowledge",
            related_topics=", ".join(related_topics) if related_topics else "none provided",
        )
        result = await self._generate_json(prompts.RECOMMEND_SYSTEM_PROMPT, prompt)
        return result.get("recommendations", [])

    async def interpret_search(self, query: str, interests: list[str]) -> list[dict]:
        prompt = prompts.SEARCH_INTERPRET_PROMPT.format(
            query=query,
            interests=", ".join(interests) if interests else "general knowledge",
        )
        result = await self._generate_json(prompts.SEARCH_INTERPRET_SYSTEM_PROMPT, prompt)
        return result.get("interpretations", [])
