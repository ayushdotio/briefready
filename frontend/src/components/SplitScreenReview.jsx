import { useMemo, useState } from "react";
import {
  CATEGORY_LABELS,
  canHighlightInOriginal,
  canShowVerifiedQuote,
  getDisplayValue,
  isDowngradedItem,
} from "../utils/formatters";
import {
  AlertTriangleIcon,
  CheckIcon,
  EditIcon,
  ShieldAlertIcon,
  XIcon,
} from "./Icons";
import { OriginalTextViewer } from "./OriginalTextViewer";
import {
  ContradictionBadge,
  StatusBadge,
  VerificationPill,
} from "./StatusBadge";

export function SplitScreenReview({
  originalText,
  items,
  contradictions,
  replySourcedItemIds = [],
  selectedItemId,
  onSelectItem,
  onContradictionDecision,
  onJumpToEditor,
}) {
  const [filter, setFilter] = useState("all");
  const [activeHighlight, setActiveHighlight] = useState(null);

  const highlights = useMemo(() => {
    const list = [];

    for (const item of items) {
      if (!canHighlightInOriginal(item, replySourcedItemIds)) continue;
      list.push({
        id: `item:${item.id}`,
        itemId: item.id,
        start: item.start_idx,
        end: item.end_idx,
        kind: item.status === "confirmed" ? "confirmed" : "unclear",
        label: item.label,
      });
    }

    for (const contra of contradictions) {
      if (contra.user_decision === "dismissed") continue;
      if (contra.source_a === "original") {
        list.push({
          id: `contra:${contra.id}:a`,
          contraId: contra.id,
          start: contra.start_a,
          end: contra.end_a,
          kind: "contradiction",
          label: `Conflict A: "${contra.quote_a}"`,
        });
      }
      if (contra.source_b === "original") {
        list.push({
          id: `contra:${contra.id}:b`,
          contraId: contra.id,
          start: contra.start_b,
          end: contra.end_b,
          kind: "contradiction",
          label: `Conflict B: "${contra.quote_b}"`,
        });
      }
    }

    return list;
  }, [items, contradictions, replySourcedItemIds]);

  const counts = useMemo(
    () => ({
      all: items.length,
      confirmed: items.filter((i) => i.status === "confirmed").length,
      unclear: items.filter((i) => i.status === "unclear").length,
      missing: items.filter((i) => i.status === "missing").length,
      contradictions: contradictions.filter((c) => c.user_decision !== "dismissed").length,
    }),
    [items, contradictions]
  );

  const filteredItems = useMemo(() => {
    if (filter === "all" || filter === "contradictions") return items;
    return items.filter((item) => item.status === filter);
  }, [items, filter]);

  const handleCardClick = (item) => {
    onSelectItem?.(item.id);
    if (canHighlightInOriginal(item, replySourcedItemIds)) {
      setActiveHighlight({
        id: `item:${item.id}`,
        itemId: item.id,
        start: item.start_idx,
        end: item.end_idx,
        kind: item.status === "confirmed" ? "confirmed" : "unclear",
        label: item.label,
      });
    } else {
      setActiveHighlight(null);
    }
  };

  const handleHighlightQuote = (contra, side) => {
    const isA = side === "a";
    const source = isA ? contra.source_a : contra.source_b;
    if (source !== "original") return;
    setActiveHighlight({
      id: `contra:${contra.id}:${side}`,
      contraId: contra.id,
      start: isA ? contra.start_a : contra.start_b,
      end: isA ? contra.end_a : contra.end_b,
      kind: "contradiction",
      label: `Conflict ${side.toUpperCase()}: "${isA ? contra.quote_a : contra.quote_b}"`,
    });
  };

  const handleSelectFromText = (highlight) => {
    if (!highlight) {
      setActiveHighlight(null);
      onSelectItem?.(null);
      return;
    }
    setActiveHighlight(highlight);
    if (highlight.itemId) {
      onSelectItem?.(highlight.itemId);
      const el = document.getElementById(`review-card-${highlight.itemId}`);
      el?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    } else if (highlight.contraId) {
      const el = document.getElementById(`contra-card-${highlight.contraId}`);
      el?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  };

  const showContradictions =
    contradictions.length > 0 && (filter === "all" || filter === "contradictions");
  const showItems = filter !== "contradictions";

  return (
    <section className="split-review" aria-label="Split-screen requirement review">
      <div className="split-left">
        <OriginalTextViewer
          title="Original Client Request"
          text={originalText}
          highlights={highlights}
          activeHighlight={activeHighlight}
          onSelectHighlight={handleSelectFromText}
        />
      </div>

      <div className="split-right">
        <div className="filter-bar" role="tablist" aria-label="Filter extracted items">
          {[
            { key: "all", label: `All (${counts.all})` },
            { key: "confirmed", label: `Confirmed (${counts.confirmed})` },
            { key: "unclear", label: `Unclear (${counts.unclear})` },
            { key: "missing", label: `Missing (${counts.missing})` },
            ...(contradictions.length > 0
              ? [{ key: "contradictions", label: `Conflicts (${counts.contradictions})` }]
              : []),
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={filter === tab.key}
              className={`filter-pill ${filter === tab.key ? "filter-pill-active" : ""}`}
              onClick={() => setFilter(tab.key)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {showContradictions && (
          <div className="contradictions-section">
            <div className="section-label-row">
              <AlertTriangleIcon size={15} />
              <h3>Contradiction Alerts</h3>
              <span className="pill pill-verified">Both quotes verified</span>
            </div>
            {contradictions.map((contra) => (
              <article
                key={contra.id}
                id={`contra-card-${contra.id}`}
                className={`contra-card contra-decision-${contra.user_decision}`}
              >
                <div className="contra-card-top">
                  <ContradictionBadge decision={contra.user_decision} />
                  <span className="contra-id">{contra.id}</span>
                </div>

                <p className="contra-explanation">{contra.explanation}</p>

                <div className="contra-quotes-grid">
                  <button
                    type="button"
                    className={`contra-quote-btn ${
                      contra.source_a !== "original" ? "quote-from-reply" : ""
                    }`}
                    onClick={() => handleHighlightQuote(contra, "a")}
                    disabled={contra.source_a !== "original"}
                  >
                    <span className="quote-source-tag">
                      Quote A · {contra.source_a === "original" ? "Original" : "Reply"}
                    </span>
                    <span className="quote-text">&ldquo;{contra.quote_a}&rdquo;</span>
                  </button>

                  <button
                    type="button"
                    className={`contra-quote-btn ${
                      contra.source_b !== "original" ? "quote-from-reply" : ""
                    }`}
                    onClick={() => handleHighlightQuote(contra, "b")}
                    disabled={contra.source_b !== "original"}
                  >
                    <span className="quote-source-tag">
                      Quote B · {contra.source_b === "original" ? "Original" : "Reply"}
                    </span>
                    <span className="quote-text">&ldquo;{contra.quote_b}&rdquo;</span>
                  </button>
                </div>

                <div className="contra-actions">
                  <button
                    type="button"
                    className={`btn btn-xs ${
                      contra.user_decision === "confirmed"
                        ? "btn-danger"
                        : "btn-secondary"
                    }`}
                    onClick={() => onContradictionDecision(contra.id, "confirmed")}
                  >
                    <CheckIcon size={13} />
                    <span>Confirm Conflict</span>
                  </button>
                  <button
                    type="button"
                    className={`btn btn-xs ${
                      contra.user_decision === "dismissed"
                        ? "btn-active-neutral"
                        : "btn-ghost"
                    }`}
                    onClick={() => onContradictionDecision(contra.id, "dismissed")}
                  >
                    <XIcon size={13} />
                    <span>Dismiss</span>
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}

        {showItems && (
          <div className="items-list">
            {filteredItems.length === 0 ? (
              <div className="empty-card">
                <p>No items match the selected filter.</p>
              </div>
            ) : (
              filteredItems.map((item) => {
                const downgraded = isDowngradedItem(item);
                const showQuote = canShowVerifiedQuote(item);
                const highlightable = canHighlightInOriginal(item, replySourcedItemIds);
                const fromReply = replySourcedItemIds.includes(item.id);
                const displayValue = getDisplayValue(item);
                const isSelected = selectedItemId === item.id;

                return (
                  <article
                    key={item.id}
                    id={`review-card-${item.id}`}
                    className={`review-card status-border-${
                      downgraded ? "downgraded" : item.status
                    } ${isSelected ? "review-card-selected" : ""}`}
                    onClick={() => handleCardClick(item)}
                    onKeyDown={(e) => {
                      if (e.target !== e.currentTarget) return;
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        handleCardClick(item);
                      }
                    }}
                    tabIndex={0}
                    aria-label={`${item.label}, status ${item.status}`}
                  >
                    <div className="review-card-top">
                      <div className="review-badges">
                        <StatusBadge status={item.status} downgraded={downgraded} />
                        <span className="category-tag">
                          {CATEGORY_LABELS[item.category] || item.category}
                        </span>
                        <VerificationPill
                          verified={item.verified_by_code}
                          downgraded={downgraded}
                          edited={item.edited_by_user}
                        />
                        {fromReply && (
                          <span className="pill pill-reply">From client reply</span>
                        )}
                      </div>
                      <button
                        type="button"
                        className="btn btn-xs btn-ghost edit-shortcut"
                        onClick={(e) => {
                          e.stopPropagation();
                          onJumpToEditor?.(item.id);
                        }}
                        aria-label={`Edit ${item.label}`}
                      >
                        <EditIcon size={13} />
                        <span>Edit</span>
                      </button>
                    </div>

                    <h3 className="review-card-label">{item.label}</h3>
                    <p
                      className={`review-card-value ${
                        displayValue === "To be confirmed" ? "value-tbc" : ""
                      }`}
                    >
                      {displayValue}
                      {item.status === "unclear" && item.value && (
                        <span className="still-open-tag"> (still open)</span>
                      )}
                    </p>

                    {downgraded && (
                      <div className="downgrade-box" role="note">
                        <ShieldAlertIcon size={15} />
                        <div>
                          <strong>Auto-downgraded by backend verifier:</strong>{" "}
                          {item.downgrade_reason}
                        </div>
                      </div>
                    )}

                    {showQuote && (
                      <div className="quote-evidence">
                        <span className="quote-evidence-label">
                          {fromReply ? "Client reply quote:" : "Source quote:"}
                        </span>
                        <span className="quote-evidence-text">
                          &ldquo;{item.source_quote}&rdquo;
                        </span>
                        {highlightable && (
                          <span className="quote-click-hint">Click to highlight</span>
                        )}
                      </div>
                    )}

                    {item.edited_by_user && (
                      <p className="edited-notice">
                        Modified manually — original quote is not presented as proof of
                        this updated value.
                      </p>
                    )}

                    {item.note && <p className="review-card-note">{item.note}</p>}
                  </article>
                );
              })
            )}
          </div>
        )}
      </div>
    </section>
  );
}
