import { SAMPLE_REQUEST_PRESETS } from "../data/mockSamples";
import { getFriendlyErrorHint } from "../services/apiClient";
import { MAX_INPUT_CHARS } from "../utils/formatters";
import {
  AlertTriangleIcon,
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
        <h1 id="input-panel-heading" className="hero-title">
          Know the scope
          <span className="hero-accent-line">
            <span className="hero-accent">before you build</span>
            <span className="hero-period">.</span>
          </span>
        </h1>
        <p className="hero-subtitle">
          BriefReady turns a short client message into a brief you can both agree on.
        </p>

        <div className="trust-pillars" aria-label="How BriefReady works">
          <div className="pillar-card">
            <h3>Paste</h3>
            <p>Drop in your client&apos;s message exactly as it arrived.</p>
          </div>
          <div className="pillar-card">
            <h3>Review</h3>
            <p>See what is confirmed, unclear and missing.</p>
          </div>
          <div className="pillar-card">
            <h3>Ask</h3>
            <p>Copy the questions and send them yourself.</p>
          </div>
        </div>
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
    </section>
  );
}
