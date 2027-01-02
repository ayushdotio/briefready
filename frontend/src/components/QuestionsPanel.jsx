import { useMemo, useState } from "react";
import {
  copyToClipboard,
  formatQuestionsForClient,
  groupQuestionsByImpact,
} from "../utils/formatters";
import { AlertTriangleIcon, CheckIcon, CopyIcon } from "./Icons";
import { ImpactBadge } from "./StatusBadge";

export function QuestionsPanel({
  questions,
  items,
  contradictions,
  readiness,
  onSelectLinkedItem,
}) {
  const [copiedKey, setCopiedKey] = useState(null);

  const grouped = useMemo(() => groupQuestionsByImpact(questions), [questions]);

  const itemMap = useMemo(
    () => new Map(items.map((item) => [item.id, item])),
    [items]
  );

  const dismissedContraIds = useMemo(
    () =>
      new Set(
        contradictions
          .filter((c) => c.user_decision === "dismissed")
          .map((c) => c.id)
      ),
    [contradictions]
  );

  const handleCopy = async (key, text) => {
    try {
      await copyToClipboard(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      setCopiedKey(null);
    }
  };

  return (
    <section className="questions-panel" aria-label="Risk-ranked client questions">
      <div className="readiness-callout">
        <div className="readiness-callout-main">
          <div className="readiness-score">
            <strong>
              {readiness.confirmed} of {readiness.total}
            </strong>{" "}
            key decisions confirmed
          </div>
          <p className="muted-sm">
            {readiness.highImpactBlockers > 0
              ? `${readiness.highImpactBlockers} high-impact blocker${
                  readiness.highImpactBlockers === 1 ? "" : "s"
                } should be clarified before quoting cost or timeline.`
              : "No high-impact blockers remain open."}
          </p>
        </div>

        <div className="toolbar-actions">
          <button
            type="button"
            className="btn btn-sm btn-primary"
            onClick={() =>
              handleCopy("all", formatQuestionsForClient(questions))
            }
            disabled={questions.length === 0}
          >
            {copiedKey === "all" ? <CheckIcon size={14} /> : <CopyIcon size={14} />}
            <span>
              {copiedKey === "all"
                ? "Copied Message!"
                : "Copy All Questions"}
            </span>
          </button>

          {readiness.highImpactBlockers > 0 && (
            <button
              type="button"
              className="btn btn-sm btn-secondary"
              onClick={() =>
                handleCopy(
                  "high",
                  formatQuestionsForClient(questions, { highOnly: true })
                )
              }
            >
              {copiedKey === "high" ? (
                <CheckIcon size={14} />
              ) : (
                <CopyIcon size={14} />
              )}
              <span>
                {copiedKey === "high" ? "Copied!" : "Copy High-Impact Only"}
              </span>
            </button>
          )}
        </div>
      </div>

      {grouped.length === 0 ? (
        <div className="empty-card">
          <p>No clarification questions were generated for this brief.</p>
        </div>
      ) : (
        <div className="question-groups">
          {grouped.map((group) => (
            <div key={group.impact} className="question-group">
              <div className="question-group-header">
                <ImpactBadge impact={group.impact} />
                <span className="count-chip">{group.questions.length}</span>
              </div>

              <div className="question-list">
                {group.questions.map((q) => {
                  const isDismissed =
                    q.contradiction_id && dismissedContraIds.has(q.contradiction_id);

                  return (
                    <article
                      key={q.id}
                      className={`question-card impact-border-${q.impact} ${
                        isDismissed ? "question-muted" : ""
                      }`}
                    >
                      <div className="question-card-top">
                        <p className="question-text">{q.text}</p>
                        <button
                          type="button"
                          className="btn btn-xs btn-ghost"
                          onClick={() => handleCopy(q.id, q.text)}
                          aria-label="Copy this question"
                        >
                          {copiedKey === q.id ? (
                            <CheckIcon size={13} />
                          ) : (
                            <CopyIcon size={13} />
                          )}
                          <span>{copiedKey === q.id ? "Copied" : "Copy"}</span>
                        </button>
                      </div>

                      <p className="question-rationale">
                        <strong>Why it matters:</strong> {q.rationale}
                      </p>

                      {(q.item_ids.length > 0 || q.contradiction_id) && (
                        <div className="question-links">
                          {q.contradiction_id && (
                            <span className="pill pill-contradiction">
                              <AlertTriangleIcon size={12} />
                              <span>
                                Conflict: {q.contradiction_id}
                                {isDismissed ? " (dismissed)" : ""}
                              </span>
                            </span>
                          )}
                          {q.item_ids.map((id) => {
                            const linked = itemMap.get(id);
                            if (!linked) return null;
                            return (
                              <button
                                key={id}
                                type="button"
                                className="link-chip"
                                onClick={() => onSelectLinkedItem?.(id)}
                              >
                                {linked.label}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
