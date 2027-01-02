import { useEffect, useMemo, useState } from "react";
import { SAMPLE_REPLY_TEXT } from "../data/mockSamples";
import { getFriendlyErrorHint } from "../services/apiClient";
import {
  CATEGORY_LABELS,
  MAX_INPUT_CHARS,
  formatTimestamp,
} from "../utils/formatters";
import {
  AlertTriangleIcon,
  ArrowRightIcon,
  CheckIcon,
  HistoryIcon,
  MessageSquareIcon,
  ShieldAlertIcon,
  ShieldCheckIcon,
  SparklesIcon,
  XIcon,
} from "./Icons";
import { OriginalTextViewer } from "./OriginalTextViewer";
import { StatusBadge } from "./StatusBadge";

export function ReplyLoopDrawer({
  isOpen,
  onClose,
  replyText,
  onChangeReplyText,
  onAnalyzeReply,
  loading,
  error,
  replyAnalyzed = false,
  onDismissError,
  proposedDiffs,
  newContradictions,
  readinessIfAllAccepted,
  changeLog,
  onDecideDiff,
  onAcceptAllPending,
  onContradictionDecision,
  demoMode,
}) {
  const [drawerTab, setDrawerTab] = useState("reply");
  const [activeDiffHighlight, setActiveDiffHighlight] = useState(null);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  const replyHighlights = useMemo(() => {
    return proposedDiffs
      .filter(
        (d) =>
          d.verified_by_code &&
          typeof d.start_idx === "number" &&
          typeof d.end_idx === "number"
      )
      .map((d) => ({
        id: `diff:${d.id}`,
        diffId: d.id,
        start: d.start_idx,
        end: d.end_idx,
        kind: d.new_status === "confirmed" ? "confirmed" : "unclear",
        label: `${d.field}: "${d.reply_quote}"`,
      }));
  }, [proposedDiffs]);

  if (!isOpen) return null;

  const charCount = replyText.length;
  const isTooLong = charCount > MAX_INPUT_CHARS;
  const pendingDiffs = proposedDiffs.filter((d) => d.user_decision === "pending");

  const handleSubmit = (e) => {
    e.preventDefault();
    onAnalyzeReply();
  };

  return (
    <div className="drawer-backdrop" onClick={onClose} role="presentation">
      <aside
        className="reply-drawer"
        role="dialog"
        aria-modal="true"
        aria-label="Client reply loop and change history"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="drawer-header">
          <div className="drawer-title-group">
            <h2>Client Reply Loop</h2>
            <p className="muted-xs">
              Original request stays unchanged. Nothing updates until you accept.
            </p>
          </div>
          <button
            type="button"
            className="btn btn-icon btn-ghost"
            onClick={onClose}
            aria-label="Close reply drawer"
          >
            <XIcon size={18} />
          </button>
        </div>

        <div className="drawer-tabs" role="tablist" aria-label="Reply drawer tabs">
          <button
            type="button"
            role="tab"
            aria-selected={drawerTab === "reply"}
            className={`drawer-tab ${drawerTab === "reply" ? "drawer-tab-active" : ""}`}
            onClick={() => setDrawerTab("reply")}
          >
            <MessageSquareIcon size={15} />
            <span>Follow-Up Reply</span>
            {pendingDiffs.length > 0 && (
              <span className="count-badge">{pendingDiffs.length}</span>
            )}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={drawerTab === "history"}
            className={`drawer-tab ${drawerTab === "history" ? "drawer-tab-active" : ""}`}
            onClick={() => setDrawerTab("history")}
          >
            <HistoryIcon size={15} />
            <span>Change History</span>
            {changeLog.length > 0 && (
              <span className="count-badge count-badge-neutral">
                {changeLog.length}
              </span>
            )}
          </button>
        </div>

        <div className="drawer-body">
          {drawerTab === "reply" ? (
            <>
              <form className="reply-form" onSubmit={handleSubmit}>
                <div className="input-card-header">
                  <label htmlFor="client-reply-input" className="input-label">
                    Paste client&apos;s follow-up reply
                  </label>
                  <span
                    className={`char-counter ${isTooLong ? "char-over" : ""}`}
                  >
                    {charCount.toLocaleString()} / {MAX_INPUT_CHARS.toLocaleString()}
                  </span>
                </div>

                <textarea
                  id="client-reply-input"
                  className={`request-textarea reply-textarea ${
                    isTooLong ? "textarea-error" : ""
                  }`}
                  rows={4}
                  value={replyText}
                  onChange={(e) => onChangeReplyText(e.target.value)}
                  placeholder='Example: "Multi-page is fine, use Razorpay, launch by 20 February 2027, I will share product photos"'
                  disabled={loading}
                />

                {error && (
                  <div className="error-banner error-compact" role="alert">
                    <AlertTriangleIcon size={16} className="error-icon" />
                    <div className="error-content">
                      <strong>{error.message}</strong>
                      <p className="error-hint">{getFriendlyErrorHint(error.code)}</p>
                    </div>
                    <button
                      type="button"
                      className="btn btn-xs btn-ghost"
                      onClick={onDismissError}
                    >
                      Dismiss
                    </button>
                  </div>
                )}

                <div className="reply-form-actions">
                  <button
                    type="submit"
                    className="btn btn-primary btn-sm"
                    disabled={loading || isTooLong}
                  >
                    {loading ? (
                      <>
                        <span className="spinner" aria-hidden="true" />
                        <span>Extracting Diffs…</span>
                      </>
                    ) : (
                      <>
                        <SparklesIcon size={15} />
                        <span>
                          {demoMode ? "Preview Sample Diffs" : "Analyze Reply"}
                        </span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => onChangeReplyText(SAMPLE_REPLY_TEXT)}
                    disabled={loading}
                  >
                    Load Sample Reply
                  </button>
                </div>
              </form>

              {replyAnalyzed &&
                !loading &&
                proposedDiffs.length === 0 &&
                newContradictions.length === 0 && (
                  <div className="empty-card">
                    <p>
                      No concrete scope updates or new contradictions were found in
                      this reply.
                    </p>
                  </div>
                )}

              {proposedDiffs.length > 0 && (
                <div className="diffs-section">
                  <OriginalTextViewer
                    title="Reply Wording (Locked)"
                    text={replyText}
                    highlights={replyHighlights}
                    activeHighlight={activeDiffHighlight}
                    onSelectHighlight={setActiveDiffHighlight}
                  />

                  <div className="diffs-header-row">
                    <div>
                      <h3>Proposed Updates ({proposedDiffs.length})</h3>
                      {readinessIfAllAccepted && (
                        <p className="muted-xs">
                          If all accepted:{" "}
                          <strong>
                            {readinessIfAllAccepted.readiness_confirmed} of{" "}
                            {readinessIfAllAccepted.readiness_total}
                          </strong>{" "}
                          confirmed ·{" "}
                          {readinessIfAllAccepted.high_impact_blockers} high-impact
                          blocker
                          {readinessIfAllAccepted.high_impact_blockers === 1 ? "" : "s"}
                        </p>
                      )}
                    </div>
                    {pendingDiffs.length > 1 && (
                      <button
                        type="button"
                        className="btn btn-xs btn-secondary"
                        onClick={onAcceptAllPending}
                      >
                        <CheckIcon size={13} />
                        <span>Accept All Pending</span>
                      </button>
                    )}
                  </div>

                  <div className="diffs-list">
                    {proposedDiffs.map((diff) => {
                      const isPending = diff.user_decision === "pending";
                      return (
                        <article
                          key={diff.id}
                          className={`diff-card diff-decision-${diff.user_decision}`}
                          onClick={() => {
                            if (
                              diff.verified_by_code &&
                              typeof diff.start_idx === "number" &&
                              typeof diff.end_idx === "number"
                            ) {
                              setActiveDiffHighlight({
                                id: `diff:${diff.id}`,
                                diffId: diff.id,
                                start: diff.start_idx,
                                end: diff.end_idx,
                                kind:
                                  diff.new_status === "confirmed"
                                    ? "confirmed"
                                    : "unclear",
                                label: diff.field,
                              });
                            }
                          }}
                        >
                          <div className="diff-card-top">
                            <div className="review-badges">
                              <span className="category-tag">
                                {CATEGORY_LABELS[diff.category] || diff.category}
                              </span>
                              <StatusBadge status={diff.new_status} />
                              {diff.verified_by_code ? (
                                <span className="pill pill-verified">
                                  <ShieldCheckIcon size={12} />
                                  <span>Verified</span>
                                </span>
                              ) : (
                                <span className="pill pill-downgraded">
                                  <ShieldAlertIcon size={12} />
                                  <span>Unverified quote</span>
                                </span>
                              )}
                              {diff.item_id === null && (
                                <span className="pill pill-reply">New item</span>
                              )}
                            </div>
                          </div>

                          <h4 className="diff-field-title">{diff.field}</h4>

                          <div className="diff-compare">
                            <div className="diff-side diff-old">
                              <span className="diff-side-label">Before</span>
                              <span className="diff-side-val">
                                {diff.old_value ?? "To be confirmed"}
                              </span>
                            </div>
                            <ArrowRightIcon size={16} className="diff-arrow" />
                            <div className="diff-side diff-new">
                              <span className="diff-side-label">After</span>
                              <span className="diff-side-val">{diff.new_value}</span>
                            </div>
                          </div>

                          {diff.verified_by_code ? (
                            <div className="quote-evidence">
                              <span className="quote-evidence-label">Reply quote:</span>
                              <span className="quote-evidence-text">
                                &ldquo;{diff.reply_quote}&rdquo;
                              </span>
                            </div>
                          ) : (
                            <p className="brief-row-warning">
                              Reply quote could not be verified verbatim — status forced
                              to Unclear.
                            </p>
                          )}

                          {diff.resolves_contradiction_ids?.length > 0 && (
                            <p className="diff-resolves-note">
                              Resolves conflict:{" "}
                              <strong>
                                {diff.resolves_contradiction_ids.join(", ")}
                              </strong>
                            </p>
                          )}

                          <div className="diff-actions">
                            {isPending ? (
                              <>
                                <button
                                  type="button"
                                  className="btn btn-xs btn-primary"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onDecideDiff(diff.id, "accepted");
                                  }}
                                >
                                  <CheckIcon size={13} />
                                  <span>Accept</span>
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-xs btn-ghost"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onDecideDiff(diff.id, "rejected");
                                  }}
                                >
                                  <XIcon size={13} />
                                  <span>Reject</span>
                                </button>
                              </>
                            ) : (
                              <span
                                className={`pill ${
                                  diff.user_decision === "accepted"
                                    ? "pill-verified"
                                    : "pill-locked"
                                }`}
                              >
                                {diff.user_decision === "accepted"
                                  ? "Accepted & logged"
                                  : "Rejected & logged"}
                              </span>
                            )}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </div>
              )}

              {newContradictions.length > 0 && (
                <div className="diffs-section">
                  <h3>New Contradictions Found ({newContradictions.length})</h3>
                  {newContradictions.map((c) => (
                    <article
                      key={c.id}
                      className={`contra-card contra-decision-${c.user_decision}`}
                    >
                      <p className="contra-explanation">{c.explanation}</p>
                      <div className="contra-quotes-grid">
                        <div className="contra-quote-btn">
                          <span className="quote-source-tag">{c.source_a}</span>
                          <span className="quote-text">&ldquo;{c.quote_a}&rdquo;</span>
                        </div>
                        <div className="contra-quote-btn">
                          <span className="quote-source-tag">{c.source_b}</span>
                          <span className="quote-text">&ldquo;{c.quote_b}&rdquo;</span>
                        </div>
                      </div>
                      <div className="contra-actions">
                        <button
                          type="button"
                          className={`btn btn-xs ${
                            c.user_decision === "confirmed"
                              ? "btn-danger"
                              : "btn-secondary"
                          }`}
                          onClick={() => onContradictionDecision(c.id, "confirmed")}
                        >
                          <CheckIcon size={13} />
                          <span>Confirm Conflict</span>
                        </button>
                        <button
                          type="button"
                          className={`btn btn-xs ${
                            c.user_decision === "dismissed"
                              ? "btn-active-neutral"
                              : "btn-ghost"
                          }`}
                          onClick={() => onContradictionDecision(c.id, "dismissed")}
                        >
                          <XIcon size={13} />
                          <span>Dismiss</span>
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </>
          ) : (
            <div className="history-section">
              {changeLog.length === 0 ? (
                <div className="empty-card">
                  <p>
                    No changes logged yet. Accept or reject proposed reply diffs to
                    build an auditable change history.
                  </p>
                </div>
              ) : (
                <ol className="history-timeline">
                  {[...changeLog].reverse().map((entry) => (
                    <li key={entry.id} className="history-item">
                      <div className="history-item-top">
                        <span
                          className={`badge ${
                            entry.decision === "accepted"
                              ? "badge-confirmed"
                              : "badge-missing"
                          }`}
                        >
                          {entry.decision === "accepted" ? "Accepted" : "Rejected"}
                        </span>
                        <span className="history-time">
                          {formatTimestamp(entry.decided_at)}
                        </span>
                      </div>
                      <strong className="history-field">{entry.field}</strong>
                      <div className="history-diff-line">
                        <span className="value-tbc">
                          {entry.old_value ?? "To be confirmed"}
                        </span>
                        <ArrowRightIcon size={13} />
                        <span>{entry.new_value}</span>
                      </div>
                      {entry.reply_quote && (
                        <p className="history-quote">
                          &ldquo;{entry.reply_quote}&rdquo;
                        </p>
                      )}
                    </li>
                  ))}
                </ol>
              )}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
