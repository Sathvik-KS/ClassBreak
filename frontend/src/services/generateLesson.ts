// One shared flow: generate a lesson on the backend, then persist it locally.
// Used by the Discover feed and by "related topic" chips in the lesson view.

import { api } from './api';
import { saveLessonIfMissing, findLessonByTopic } from './lessonStore';
import { normalizeDifficulty } from '../utils/helpers';
import { notifyAiCallDone } from '../hooks/useAiStatus';
import type { Lesson } from '../types';

export async function generateAndSaveLesson(
  topic: string,
  durationMinutes: number,
  depth: string,
  titleHint = "",
  interests: string[] = [],
): Promise<Lesson> {
  const existing = await findLessonByTopic(topic);
  if (existing) return existing;

  const lesson = await api.generateLesson({
    topic,
    duration_minutes: durationMinutes,
    depth: normalizeDifficulty(depth),
    title_hint: titleHint || undefined,
    interests: interests.length ? interests : undefined,
  });
  await saveLessonIfMissing(lesson);
  notifyAiCallDone();
  return lesson;
}
