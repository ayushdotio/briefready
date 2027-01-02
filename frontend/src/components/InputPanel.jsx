import { SAMPLE_REQUEST_PRESETS } from "../data/mockSamples";
import { getFriendlyErrorHint } from "../services/apiClient";
import { MAX_INPUT_CHARS } from "../utils/formatters";
import {
  AlertTriangleIcon,
  ShieldCheckIcon,
  SparklesIcon,
  ZapIcon,
} from "./Icons";

export function InputPanel({
  inputText,
  onChangeText,
  onAnalyze,
  onRunDemo,
  loading,
  error,
  onDismissError,
  demoMode,
  hasBrief,
  onBackToReview,
}) {
  const charCount = inputText.length;
  const isTooLong = charCount > MAX_INPUT_CHARS;
  const nearLimit = charCount >= 4500 && !isTooLong;
  const fillPercent = Math.min(100, Math.round((charCount / MAX_INPUT_CHARS) * 100));

  const handleSubmit = (e) => {
    e.preventDefault();
    onAnalyze();
  };

  return (
    <section className="input-panel" aria-labelledby="input-panel-heading">
      <div className="input-hero">
        <div className="hero-eyebrow">
          <ShieldCheckIcon size={14} />
          <span>Evidence-backed project brief review</span>
        </div>
        <h1 id="input-panel-heading" className="hero-title">
          Turn messy client chats into a{" "}
          <span className="hero-accent">verified draft brief</span>
        </h1>
        <p className="hero-subtitle">
          Paste a single WhatsApp message, DM, or casual email. BriefReady extracts
          requirements, verifies every quote deterministically, flags contradictions,
          and drafts risk-ranked questions — zero logins required.
        </p>
      </div>

      <div className="privacy-banner" role="note">
        <AlertTriangleIcon size={18} className="privacy-icon" />
        <div>
          <strong>Privacy Notice:</strong> Do not paste passwords, API keys, payment
          credentials, or sensitive secrets. Before calling any AI model, the backend
          masks <strong>emails, phone numbers, and URLs</strong> — note that{" "}
          <em>client names and other personal details are not masked</em>.
        </div>
      </div>

      {error && (
        <div className="error-banner" role="alert">
          <AlertTriangleIcon size={18} className="error-icon" />
          <div className="error-content">
            <div className="error-head">
              <strong>{error.message}</strong>
              {error.code && <code className="error-code">{error.code}</code>}
            </div>
            <p className="error-hint">{getFriendlyErrorHint(error.code)}</p>
          </div>
          <button
            type="button"
            className="btn btn-xs btn-ghost"
            onClick={onDismissError}
            aria-label="Dismiss error message"
          >
            Dismiss
          </button>
        </div>
      )}

      <form className="input-card" onSubmit={handleSubmit}>
        <div className="input-card-header">
          <label htmlFor="client-request-input" className="input-label">
            Raw client request
          </label>
          <span
            className={`char-counter ${
              isTooLong ? "char-over" : nearLimit ? "char-warn" : ""
            }`}
            aria-live="polite"
          >
            {charCount.toLocaleString()} / {MAX_INPUT_CHARS.toLocaleString()} chars
          </span>
        </div>

        <textarea
          id="client-request-input"
          className={`request-textarea ${isTooLong ? "textarea-error" : ""}`}
          value={inputText}
          onChange={(e) => onChangeText(e.target.value)}
          placeholder='Example: "I need a modern e-commerce website with payment integration. Keep it simple as a one-page site, with a separate blog and customer login, and finish it ASAP."'
          rows={7}
          disabled={loading}
          aria-describedby="char-limit-help"
        />

        <div className="char-bar-track" aria-hidden="true">
          <div
            className={`char-bar-fill ${
              isTooLong ? "fill-over" : nearLimit ? "fill-warn" : ""
            }`}
            style={{ width: `${fillPercent}%` }}
          />
        </div>

        <div id="char-limit-help" className="input-helper-row">
          {isTooLong ? (
            <span className="helper-error">
              Exceeds the 5,000-character limit by{" "}
              {(charCount - MAX_INPUT_CHARS).toLocaleString()} characters. Please trim
              before analyzing.
            </span>
          ) : (
            <span className="helper-muted">
              Your original text stays locked side by side with the extracted brief.
              Data stays in your browser&apos;s localStorage.
            </span>
          )}
        </div>

        <div className="input-actions">
          <div className="input-actions-left">
            <button
              type="submit"
              className="btn btn-primary btn-lg"
              disabled={loading || isTooLong}
            >
              {loading ? (
                <>
                  <span className="spinner" aria-hidden="true" />
                  <span>Analyzing &amp; Verifying…</span>
                </>
              ) : (
                <>
                  <SparklesIcon size={17} />
                  <span>{demoMode ? "Analyze (Demo Data)" : "Analyze Request"}</span>
                </>
              )}
            </button>

            <button
              type="button"
              className="btn btn-secondary btn-lg"
              onClick={onRunDemo}
              disabled={loading}
            >
              <ZapIcon size={16} />
              <span>Try Offline Demo</span>
            </button>
          </div>

          {hasBrief && (
            <button
              type="button"
              className="btn btn-ghost"
              onClick={onBackToReview}
            >
              Back to current brief
            </button>
          )}
        </div>

        <div className="presets-section">
          <span className="presets-label">Load a sample request:</span>
          <div className="presets-list">
            {SAMPLE_REQUEST_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                className="preset-chip"
                onClick={() => onChangeText(preset.text)}
                title={preset.description}
                disabled={loading}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>
      </form>

      <div className="trust-pillars" aria-label="How BriefReady verifies your brief">
        <div className="pillar-card">
          <span className="pillar-step">1</span>
          <h3>Quote-Backed Proof</h3>
          <p>
            Every <strong>Confirmed</strong> item cites a verbatim span verified by
            deterministic backend code. Unverified AI guesses are auto-downgraded.
          </p>
        </div>
        <div className="pillar-card">
          <span className="pillar-step">2</span>
          <h3>Contradiction Detector</h3>
          <p>
            Spots conflicting instructions (like <em>one-page site</em> +{" "}
            <em>separate blog</em>) with both quotes checked verbatim before flagging.
          </p>
        </div>
        <div className="pillar-card">
          <span className="pillar-step">3</span>
          <h3>Client Reply Loop</h3>
          <p>
            Paste follow-up answers to review side-by-side diffs and keep an auditable
            change history — nothing updates until you approve.
          </p>
        </div>
      </div>
    </section>
  );
}
