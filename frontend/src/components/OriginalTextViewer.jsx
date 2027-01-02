import { useEffect, useMemo, useRef } from "react";
import { LockIcon } from "./Icons";

/**
 * Renders locked, read-only text (original request or client reply) with exact
 * backend-computed UTF-16 character span highlights (`start` inclusive, `end` exclusive).
 * All user text is rendered strictly as plain text React nodes — never raw HTML.
 */
export function OriginalTextViewer({
  title = "Original Client Request",
  text,
  highlights = [],
  activeHighlight = null,
  onSelectHighlight,
  emptyMessage = "No text provided.",
}) {
  const activeMarkRef = useRef(null);

  useEffect(() => {
    if (activeMarkRef.current) {
      activeMarkRef.current.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    }
  }, [activeHighlight]);

  const segments = useMemo(() => {
    if (!text) return [];
    const len = text.length;

    // Collect valid, clamped ranges only. Never perform quote matching in the browser.
    const validRanges = [];
    for (const h of highlights) {
      if (
        typeof h.start !== "number" ||
        typeof h.end !== "number" ||
        h.start < 0 ||
        h.end > len ||
        h.end <= h.start
      ) {
        continue;
      }
      validRanges.push(h);
    }

    // Build boundary points so overlapping highlights render cleanly without duplicating text.
    const boundaries = new Set([0, len]);
    if (
      activeHighlight &&
      typeof activeHighlight.start === "number" &&
      typeof activeHighlight.end === "number" &&
      activeHighlight.start >= 0 &&
      activeHighlight.end <= len &&
      activeHighlight.end > activeHighlight.start
    ) {
      boundaries.add(activeHighlight.start);
      boundaries.add(activeHighlight.end);
    }
    for (const r of validRanges) {
      boundaries.add(r.start);
      boundaries.add(r.end);
    }

    const sortedPoints = [...boundaries].sort((a, b) => a - b);
    const result = [];

    for (let i = 0; i < sortedPoints.length - 1; i += 1) {
      const segStart = sortedPoints[i];
      const segEnd = sortedPoints[i + 1];
      const slice = text.slice(segStart, segEnd);

      const covering = validRanges.filter(
        (r) => r.start <= segStart && r.end >= segEnd
      );
      const isActiveExact =
        activeHighlight &&
        activeHighlight.start <= segStart &&
        activeHighlight.end >= segEnd;

      // Priority: active > contradiction > unclear > confirmed
      let primary = null;
      if (isActiveExact) {
        primary =
          covering.find((c) => c.id === activeHighlight.id) || {
            id: activeHighlight.id,
            kind: activeHighlight.kind || "active",
            label: activeHighlight.label || "Selected span",
          };
      } else if (covering.length > 0) {
        const order = { contradiction: 0, unclear: 1, confirmed: 2, diff: 3 };
        primary = [...covering].sort(
          (a, b) => (order[a.kind] ?? 9) - (order[b.kind] ?? 9)
        )[0];
      }

      result.push({
        key: `${segStart}-${segEnd}`,
        start: segStart,
        end: segEnd,
        text: slice,
        primary,
        isActive: Boolean(isActiveExact),
      });
    }

    return result;
  }, [text, highlights, activeHighlight]);

  let attachedActiveRef = false;

  return (
    <div className="original-pane">
      <div className="original-pane-header">
        <div className="original-pane-title">
          <LockIcon size={15} />
          <h2>{title}</h2>
        </div>
        <span className="pill pill-locked">
          Read-only · {text ? text.length.toLocaleString() : 0} chars
        </span>
      </div>

      {activeHighlight && (
        <div className="active-span-banner" role="status" aria-live="polite">
          <span>
            Highlighting: <strong>{activeHighlight.label}</strong>{" "}
            <code className="offset-code">
              [{activeHighlight.start}–{activeHighlight.end}]
            </code>
          </span>
          {onSelectHighlight && (
            <button
              type="button"
              className="btn btn-xs btn-ghost"
              onClick={() => onSelectHighlight(null)}
            >
              Clear
            </button>
          )}
        </div>
      )}

      <div className="original-text-body" tabIndex={0} aria-label={title}>
        {!text ? (
          <p className="empty-inline">{emptyMessage}</p>
        ) : (
          <p className="original-prose">
            {segments.map((seg) => {
              if (!seg.primary) {
                return <span key={seg.key}>{seg.text}</span>;
              }
              const shouldAttachRef = seg.isActive && !attachedActiveRef;
              if (shouldAttachRef) attachedActiveRef = true;

              const cls = [
                "quote-mark",
                `quote-mark-${seg.primary.kind}`,
                seg.isActive ? "quote-mark-active" : "",
              ]
                .filter(Boolean)
                .join(" ");

              return (
                <mark
                  key={seg.key}
                  ref={shouldAttachRef ? activeMarkRef : null}
                  className={cls}
                  role="button"
                  tabIndex={0}
                  title={seg.primary.label}
                  onClick={() => onSelectHighlight?.(seg.primary)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onSelectHighlight?.(seg.primary);
                    }
                  }}
                >
                  {seg.text}
                </mark>
              );
            })}
          </p>
        )}
      </div>

      <div className="highlight-legend" aria-label="Highlight color legend">
        <span className="legend-item">
          <span className="legend-swatch swatch-confirmed" aria-hidden="true" />
          Confirmed quote
        </span>
        <span className="legend-item">
          <span className="legend-swatch swatch-unclear" aria-hidden="true" />
          Unclear / vague
        </span>
        <span className="legend-item">
          <span className="legend-swatch swatch-contradiction" aria-hidden="true" />
          Contradiction
        </span>
      </div>
    </div>
  );
}
