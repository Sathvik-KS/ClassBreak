import { useEffect, useState } from 'react';
import { Check, Loader2, Server, ShieldCheck, Zap, FlaskConical } from 'lucide-react';
import { usePreferences } from '../hooks/usePreferences';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { api, API_BASE } from '../services/api';
import { DOMAINS, SESSION_DURATIONS } from '../utils/constants';

type Health = {
  status: string;
  ai_provider: string;
  ai_model: string;
  version: string;
  usage: {
    date: string;
    requests_today: number;
    prompt_tokens_today: number;
    response_tokens_today: number;
    total_tokens_today: number;
  };
} | null;

export default function SettingsPage() {
  const { preferences, toggleInterest, setDuration } = usePreferences();
  const isOnline = useOnlineStatus();
  const [health, setHealth] = useState<Health>(null);
  const [healthError, setHealthError] = useState(false);
  const [checking, setChecking] = useState(false);

  const checkBackend = () => {
    setChecking(true);
    setHealthError(false);
    api.health()
      .then(setHealth)
      .catch(() => setHealthError(true))
      .finally(() => setChecking(false));
  };

  useEffect(() => {
    if (isOnline) checkBackend();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOnline]);

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Settings</h1>
          <p className="muted">Tune ClassBreak to you</p>
        </div>
      </div>

      <section className="card">
        <h3>Interests</h3>
        <p className="muted small">Used to personalize your discovery feed.</p>
        <div className="chip-row wrap">
          {DOMAINS.map(d => {
            const active = preferences.interests.includes(d.id);
            return (
              <button
                key={d.id}
                className={active ? 'chip chip-toggle active' : 'chip chip-toggle'}
                onClick={() => void toggleInterest(d.id)}
              >
                {active ? <Check size={12} /> : null} {d.emoji} {d.label}
              </button>
            );
          })}
        </div>
      </section>

      <section className="card">
        <h3>Default lesson length</h3>
        <div className="chip-row wrap">
          {SESSION_DURATIONS.map(d => (
            <button
              key={d.value}
              className={preferences.defaultDuration === d.value ? 'chip chip-toggle active' : 'chip chip-toggle'}
              onClick={() => void setDuration(d.value)}
            >
              {d.label} — {d.description}
            </button>
          ))}
        </div>
      </section>

      <section className="card">
        <h3><Server size={17} /> Backend</h3>
        {checking && <p className="muted"><Loader2 size={14} className="spin" /> Checking…</p>}
        {health && (
          <>
            <div className="ai-status-row">
              {health.ai_provider === 'gemini' ? (
                <span className="ai-badge ai-badge-live">
                  <Zap size={13} /> Gemini AI · {health.ai_model}
                </span>
              ) : (
                <span className="ai-badge ai-badge-mock">
                  <FlaskConical size={13} /> Mock data
                </span>
              )}
              <span className="muted small">v{health.version}</span>
            </div>

            {health.ai_provider === 'gemini' && (
              <div className="usage-grid">
                <div className="usage-cell">
                  <span className="usage-value">{health.usage.requests_today}</span>
                  <span className="usage-label">requests today</span>
                </div>
                <div className="usage-cell">
                  <span className="usage-value">{health.usage.total_tokens_today.toLocaleString()}</span>
                  <span className="usage-label">tokens used</span>
                </div>
                <div className="usage-cell">
                  <span className="usage-value">{health.usage.prompt_tokens_today.toLocaleString()}</span>
                  <span className="usage-label">prompt tokens</span>
                </div>
                <div className="usage-cell">
                  <span className="usage-value">{health.usage.response_tokens_today.toLocaleString()}</span>
                  <span className="usage-label">response tokens</span>
                </div>
              </div>
            )}

            {health.ai_provider === 'mock' && (
              <p className="muted small">Add a <code>GEMINI_API_KEY</code> in <code>backend/.env</code> for real AI lessons.</p>
            )}
          </>
        )}
        {healthError && <p className="muted">Backend unreachable at {API_BASE}.</p>}
        <button className="btn btn-ghost btn-sm" onClick={checkBackend} disabled={checking || !isOnline}>
          Re-check
        </button>
      </section>

      <section className="card">
        <h3><ShieldCheck size={17} /> Privacy</h3>
        <p className="muted small">
          ClassBreak is guest-first: your interests, saved lessons, quiz history, and review
          schedule live only in this browser (IndexedDB) — never on a server. The backend sees
          only generation requests and keeps no user data.
        </p>
      </section>
    </div>
  );
}
