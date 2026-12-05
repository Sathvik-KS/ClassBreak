// Dexie IndexedDB database for ClassBreak

import Dexie, { type Table } from 'dexie';
import type { SavedLesson, QuizAttempt, ReviewItem, Preferences, FeedHistoryItem, FeedItem } from '../types';

export interface FeedCache {
  id: 'default';
  items: FeedItem[];
  fetchedAt: string;    // ISO — when this batch was generated
  interests: string[];  // interests that were active at fetch time
}

export class ClassBreakDB extends Dexie {
  preferences!: Table<Preferences>;
  lessons!: Table<SavedLesson>;
  quizAttempts!: Table<QuizAttempt>;
  reviewItems!: Table<ReviewItem>;
  feedHistory!: Table<FeedHistoryItem>;
  feedCache!: Table<FeedCache>;

  constructor() {
    super('classbreak');
    // NOTE: only valid IndexedDB key types (string/number/date) may be indexed.
    // Boolean fields (isDownloaded, synced) must NOT be indexed — boolean
    // values are not valid keys, so such records are silently excluded from
    // the index and index queries can never match them. Query with .filter().
    this.version(1).stores({
      preferences: 'id',
      lessons: 'id, topic, domain, savedAt',
      quizAttempts: 'id, lessonId, completedAt',
      reviewItems: 'id, lessonId, nextReviewAt',
      feedHistory: 'id, feedItemId, timestamp',
    });
    // Version 2 adds the feed cache table (single-row, keyed 'default').
    this.version(2).stores({
      preferences: 'id',
      lessons: 'id, topic, domain, savedAt',
      quizAttempts: 'id, lessonId, completedAt',
      reviewItems: 'id, lessonId, nextReviewAt',
      feedHistory: 'id, feedItemId, timestamp',
      feedCache: 'id',
    });
  }
}

export const db = new ClassBreakDB();

// Initialize default preferences if not set
export async function ensureDefaults() {
  const existing = await db.preferences.get('default');
  if (!existing) {
    await db.preferences.put({
      id: 'default',
      interests: [],
      excludedTopics: [],
      defaultDuration: 5,
      theme: 'light',
      updatedAt: new Date().toISOString(),
    });
  }
}