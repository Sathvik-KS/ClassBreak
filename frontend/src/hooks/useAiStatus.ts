// Fetches /api/health once on mount and re-fetches after every AI call
// that triggers a custom event. Provides live token remaining count.

import { useCallback, useEffect, useState } from 'react';
import { api } from '../services/api';

const FREE_TIER_REQUESTS_PER_DAY = 500;

export interface AiStatus {
  provider: 'gemini' | 'mock' | null; // null = not yet loaded
  model: string;
  requestsToday: number;
  requestsRemaining: number;
  totalTokensToday: number;
}

const DEFAULT: AiStatus = {
  provider: null,
  model: '',
  requestsToday: 0,
  requestsRemaining: FREE_TIER_REQUESTS_PER_DAY,
  totalTokensToday: 0,
};

export function useAiStatus() {
  const [status, setStatus] = useState<AiStatus>(DEFAULT);

  const refresh = useCallback(() => {
    api.health()
      .then(h => {
        setStatus({
          provider: h.ai_provider as 'gemini' | 'mock',
          model: h.ai_model,
          requestsToday: h.usage.requests_today,
          requestsRemaining: Math.max(0, FREE_TIER_REQUESTS_PER_DAY - h.usage.requests_today),
          totalTokensToday: h.usage.total_tokens_today,
        });
      })
      .catch(() => {
        // Backend unreachable — leave existing state, don't flash an error in the header
      });
  }, []);

  // Initial load
  useEffect(() => {
    refresh();
  }, [refresh]);

  // Re-fetch whenever the app regains focus (tab switch back, phone unlock)
  useEffect(() => {
    window.addEventListener('focus', refresh);
    window.addEventListener(AI_STATUS_REFRESH_EVENT, refresh);
    return () => {
      window.removeEventListener('focus', refresh);
      window.removeEventListener(AI_STATUS_REFRESH_EVENT, refresh);
    };
  }, [refresh]);

  return { status, refresh };
}

// Call this after any AI action completes to bump the counter immediately
// without waiting for a focus event.
export const AI_STATUS_REFRESH_EVENT = 'classbreak:ai-call-done';

export function notifyAiCallDone() {
  window.dispatchEvent(new CustomEvent(AI_STATUS_REFRESH_EVENT));
}
