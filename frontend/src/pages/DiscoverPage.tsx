import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { RefreshCw, Sparkles, Loader2, Compass, Search, X } from 'lucide-react';
import { api, ApiError } from '../services/api';
import { generateAndSaveLesson } from '../services/generateLesson';
import { recordFeedShown, recentFeedHistoryIds, getCachedFeed, saveFeedCache } from '../services/lessonStore';
import { usePreferences } from '../hooks/usePreferences';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { getDomainColor, getDifficultyColor } from '../utils/helpers';
import type { FeedItem, SearchInterpretation } from '../types';

export default function DiscoverPage() {
  const navigate = useNavigate();
  const isOnline = useOnlineStatus();
  const { preferences } = usePreferences();

  const [items, setItems] = useState<FeedItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [generatingTopic, setGeneratingTopic] = useState<string | null>(null);
  const [fromCache, setFromCache] = useState(false);

  // Search state
  const [query, setQuery] = useState('');
  const [interpreting, setInterpreting] = useState(false);
  const [interpretations, setInterpretations] = useState<SearchInterpretation[] | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const loadFeed = useCallback(async (forceRefresh = false) => {
    setLoading(true);
    setError(null);

    if (!forceRefresh) {
      const cached = await getCachedFeed(preferences.interests);
      if (cached) {
        setItems(cached);
        setFromCache(true);
        setLoading(false);
        return;
      }
    }

    setFromCache(false);
    try {
      const historyIds = await recentFeedHistoryIds(20);
      const res = await api.discoverFeed({
        interests: preferences.interests,
        excluded_topics: preferences.excludedTopics,
        history_ids: historyIds,
        count: 10,
      });
      setItems(res.items);
      await saveFeedCache(res.items, preferences.interests);
      await recordFeedShown(res.items);
    } catch (e) {
      if (e instanceof ApiError && e.status === 0) {
        setError('Cannot reach the ClassBreak backend. Start it (see README) and try again.');
      } else {
        setError(e instanceof Error ? e.message : 'Failed to load feed');
      }
    } finally {
      setLoading(false);
    }
  }, [preferences.interests, preferences.excludedTopics]);

  useEffect(() => {
    void loadFeed();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSearch = async () => {
    const q = query.trim();
    if (!q || interpreting || generatingTopic !== null) return;
    setError(null);
    setInterpretations(null);
    setInterpreting(true);
    try {
      const res = await api.interpretSearch({
        query: q,
        interests: preferences.interests,
      });
      setInterpretations(res.interpretations);
    } catch (e) {
      setError(
        e instanceof ApiError && e.status === 0
          ? 'Cannot reach the backend.'
          : e instanceof ApiError && e.status === 429
            ? e.message
            : 'Could not interpret that search. Try rephrasing it.',
      );
    } finally {
      setInterpreting(false);
    }
  };

  const handlePickInterpretation = async (interp: SearchInterpretation) => {
    setGeneratingTopic(interp.topic);
    setError(null);
    try {
      const lesson = await generateAndSaveLesson(
        interp.topic,
        preferences.defaultDuration,
        'beginner',
        interp.title,
        preferences.interests,
      );
      setQuery('');
      setInterpretations(null);
      navigate(`/lesson/${lesson.id}`);
    } catch (e) {
      setError(
        e instanceof ApiError && e.status === 0
          ? 'Cannot reach the backend to generate this lesson.'
          : e instanceof ApiError && e.status === 429
            ? e.message
            : 'Could not generate that lesson. Try another.',
      );
    } finally {
      setGeneratingTopic(null);
    }
  };

  const clearSearch = () => {
    setQuery('');
    setInterpretations(null);
    setError(null);
    searchInputRef.current?.focus();
  };

  const handleLearn = async (item: FeedItem) => {
    setGeneratingTopic(item.topic);
    setError(null);
    try {
      const lesson = await generateAndSaveLesson(
        item.topic,
        preferences.defaultDuration,
        item.difficulty,
        item.title,
      );
      navigate(`/lesson/${lesson.id}`);
    } catch (e) {
      setError(
        e instanceof ApiError && e.status === 0
          ? 'Cannot reach the backend to generate this lesson.'
          : e instanceof ApiError && e.status === 429
            ? e.message
            : 'Could not generate this lesson. Try another topic.',
      );
    } finally {
      setGeneratingTopic(null);
    }
  };

  if (!isOnline && items.length === 0) {
    return (
      <div className="page">
        <div className="empty-state">
          <Compass size={36} className="muted-icon" />
          <h2>You're offline</h2>
          <p>Discovery needs a connection. Your <Link to="/saved">downloaded lessons</Link> are still readable.</p>
        </div>
      </div>
    );
  }

  const isBusy = interpreting || generatingTopic !== null;

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Discover</h1>
          <p className="muted">Something intriguing for your next break</p>
        </div>
        <button
          className="icon-btn"
          onClick={() => void loadFeed(true)}
          disabled={loading}
          aria-label="Refresh feed"
        >
          <RefreshCw size={18} className={loading ? 'spin' : ''} />
        </button>
      </div>

      {/* Search bar */}
      <form
        className="search-bar"
        onSubmit={e => { e.preventDefault(); void handleSearch(); }}
      >
        <div className="search-input-wrap">
          <Search size={16} className="search-icon" />
          <input
            ref={searchInputRef}
            className="search-input"
            type="text"
            placeholder="Search any topic — RAG, stoicism, jazz theory…"
            value={query}
            onChange={e => { setQuery(e.target.value); setInterpretations(null); }}
            disabled={isBusy || !isOnline}
            aria-label="Search for a topic"
            maxLength={200}
          />
          {(query || interpretations) && (
            <button
              type="button"
              className="search-clear"
              onClick={clearSearch}
              aria-label="Clear search"
            >
              <X size={14} />
            </button>
          )}
        </div>
        <button
          className="btn btn-primary search-btn"
          type="submit"
          disabled={!query.trim() || isBusy || !isOnline}
          aria-label="Search"
        >
          {interpreting ? <Loader2 size={16} className="spin" /> : <Search size={16} />}
          <span>Search</span>
        </button>
      </form>

      {/* Interpretation picker */}
      {interpretations && interpretations.length > 0 && (
        <div className="interp-panel">
          <p className="interp-heading">What did you mean by <strong>"{query}"</strong>?</p>
          {interpretations.map((interp, i) => (
            <button
              key={i}
              className="interp-card"
              onClick={() => void handlePickInterpretation(interp)}
              disabled={generatingTopic !== null}
            >
              <div className="interp-card-inner">
                <div className="interp-card-left">
                  <span className={`chip ${getDomainColor(interp.domain)}`}>{interp.domain}</span>
                  <span className="interp-title">{interp.title}</span>
                  <span className="interp-desc">{interp.description}</span>
                </div>
                {generatingTopic === interp.topic
                  ? <Loader2 size={16} className="spin interp-arrow" />
                  : <Sparkles size={16} className="interp-arrow" />}
              </div>
            </button>
          ))}
        </div>
      )}

      {error && <div className="banner banner-error">{error}</div>}
      {!interpretations && preferences.interests.length === 0 && (
        <div className="banner banner-info">
          Tip: pick your interests in <Link to="/settings">Settings</Link> to personalize search and feed.
        </div>
      )}
      {fromCache && !interpretations && (
        <div className="banner banner-cache">
          Showing cached feed · <button className="inline-link" onClick={() => void loadFeed(true)}>refresh</button>
        </div>
      )}

      {loading && items.length === 0 && (
        <div className="card skeleton-card">
          <Loader2 size={20} className="spin" /> <span>Thinking of interesting things…</span>
        </div>
      )}

      {!interpretations && items.length > 0 && (
        <p className="feed-section-label">Or pick something from your feed</p>
      )}

      {!interpretations && (
        <div className="feed">
          {items.map(item => (
            <article key={item.id} className="card feed-card">
              <div className="chip-row">
                <span className={`chip ${getDomainColor(item.domain)}`}>{item.domain}</span>
                <span className={`chip ${getDifficultyColor(item.difficulty)}`}>{item.difficulty}</span>
                <span className="chip chip-plain">{item.estimated_minutes} min</span>
              </div>
              <h2>{item.title}</h2>
              <p className="hook">{item.hook}</p>
              <button
                className="btn btn-primary"
                onClick={() => void handleLearn(item)}
                disabled={isBusy}
              >
                {generatingTopic === item.topic
                  ? <><Loader2 size={16} className="spin" /> Generating…</>
                  : <><Sparkles size={16} /> Learn this</>}
              </button>
            </article>
          ))}
        </div>
      )}

      {!interpretations && items.length > 0 && (
        <button className="btn btn-ghost btn-block" onClick={() => void loadFeed(true)} disabled={loading}>
          {loading ? <Loader2 size={16} className="spin" /> : <RefreshCw size={16} />} Show me more
        </button>
      )}
    </div>
  );
}

