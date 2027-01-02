export const MAX_INPUT_CHARS = 5000;

export const CATEGORY_LABELS = {
  deliverable: "Deliverables",
  feature: "Features",
  constraint: "Constraints & Style",
  deadline: "Timeline & Deadlines",
  responsibility: "Responsibilities",
  content: "Content & Assets",
  other: "Other / Commercial",
};

export const CATEGORY_ORDER = [
  "deliverable",
  "feature",
  "constraint",
  "deadline",
  "responsibility",
  "content",
  "other",
];

export const STATUS_LABELS = {
  confirmed: "Confirmed",
  unclear: "Unclear",
  missing: "Missing",
};

export const IMPACT_ORDER = ["high", "medium", "low"];

export const IMPACT_LABELS = {
  high: "High Impact",
  medium: "Medium Impact",
  low: "Low Impact",
};

// Contract Rule 4: missing items, or unclear items with null value, show "To be confirmed".
export function getDisplayValue(item) {
  if (!item) return "To be confirmed";
  if (item.status === "missing") return "To be confirmed";
  if (item.value === null || item.value === undefined || String(item.value).trim() === "") {
    return "To be confirmed";
  }
  return item.value;
}

export function isDowngradedItem(item) {
  return Boolean(item && item.downgrade_reason);
}

// Contract Rules 3 & 5:
// - Do not present a downgraded item's source_quote as the client's words.
// - Do not present an edited item's old source_quote as proof of the new value.
export function canShowVerifiedQuote(item) {
  if (!item) return false;
  if (item.edited_by_user) return false;
  if (item.downgrade_reason) return false;
  return Boolean(item.verified_by_code && item.source_quote);
}

export function canHighlightInOriginal(item, replySourcedIds = []) {
  if (!item) return false;
  if (replySourcedIds.includes(item.id)) return false;
  if (!canShowVerifiedQuote(item)) return false;
  return typeof item.start_idx === "number" && typeof item.end_idx === "number";
}

export function formatTimestamp(iso) {
  try {
    return new Date(iso).toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

export function groupItemsByCategory(items) {
  const groups = new Map();
  for (const cat of CATEGORY_ORDER) {
    groups.set(cat, []);
  }
  for (const item of items) {
    const bucket = groups.get(item.category) || groups.get("other");
    bucket.push(item);
  }
  return CATEGORY_ORDER.map((category) => ({
    category,
    title: CATEGORY_LABELS[category] || category,
    items: groups.get(category) || [],
  })).filter((g) => g.items.length > 0);
}

export function groupQuestionsByImpact(questions) {
  return IMPACT_ORDER.map((impact) => ({
    impact,
    title: IMPACT_LABELS[impact],
    questions: questions.filter((q) => q.impact === impact),
  })).filter((g) => g.questions.length > 0);
}

export function formatBriefAsMarkdown({ items, contradictions, readiness }) {
  const lines = [
    "# Draft Project Brief (BriefReady)",
    "",
    `**Readiness:** ${readiness.confirmed} of ${readiness.total} key decisions confirmed` +
      (readiness.highImpactBlockers > 0
        ? ` | ${readiness.highImpactBlockers} high-impact blocker${readiness.highImpactBlockers === 1 ? "" : "s"}`
        : ""),
    "",
  ];

  const groups = groupItemsByCategory(items);
  for (const group of groups) {
    lines.push(`## ${group.title}`);
    for (const item of group.items) {
      const value = getDisplayValue(item);
      const statusTag = isDowngradedItem(item)
        ? "Unclear — Unverified AI Inference"
        : item.status === "unclear" && item.value
          ? "Unclear — Still Open"
          : STATUS_LABELS[item.status] || item.status;
      const editTag = item.edited_by_user ? " [Edited]" : "";
      lines.push(`- **${item.label}:** ${value} _(${statusTag})_${editTag}`);
      if (canShowVerifiedQuote(item)) {
        lines.push(`  - Source: "${item.source_quote}"`);
      }
      if (item.downgrade_reason) {
        lines.push(`  - Downgrade note: ${item.downgrade_reason}`);
      }
      if (item.note) {
        lines.push(`  - Note: ${item.note}`);
      }
    }
    lines.push("");
  }

  const activeContradictions = contradictions.filter((c) => c.user_decision !== "dismissed");
  if (activeContradictions.length > 0) {
    lines.push("## Contradictions to Resolve");
    for (const contra of activeContradictions) {
      lines.push(
        `- **"${contra.quote_a}"** (${contra.source_a}) vs **"${contra.quote_b}"** (${contra.source_b}) — ${contra.explanation} _[${contra.user_decision}]_`
      );
    }
    lines.push("");
  }

  return lines.join("\n").trim();
}

export function formatChecklistAsText(items, checkedMap = {}) {
  const lines = [
    "Project Deliverables & Scope Checklist",
    "======================================",
    "",
  ];
  for (const item of items) {
    const check = checkedMap[item.id] ? "[x]" : "[ ]";
    const value = getDisplayValue(item);
    const status = isDowngradedItem(item)
      ? "Unclear (Unverified)"
      : STATUS_LABELS[item.status] || item.status;
    lines.push(`${check} ${item.label}: ${value} (${status})`);
  }
  return lines.join("\n");
}

export function formatQuestionsForClient(questions, { highOnly = false } = {}) {
  const filtered = highOnly ? questions.filter((q) => q.impact === "high") : questions;
  if (filtered.length === 0) return "No open clarification questions.";

  const lines = [
    highOnly
      ? "Thanks for sharing the project details! Before we lock the scope and timeline, could you confirm these key points?"
      : "Thanks for sharing the project details! To make sure we build exactly what you need, could you confirm these points?",
    "",
  ];

  filtered.forEach((q, idx) => {
    lines.push(`${idx + 1}. ${q.text}`);
    if (q.rationale) {
      lines.push(`   (Why this matters: ${q.rationale})`);
    }
  });

  return lines.join("\n");
}

export async function copyToClipboard(text) {
  if (navigator.clipboard && window.isSecureContext) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.style.position = "fixed";
  textarea.style.left = "-9999px";
  document.body.appendChild(textarea);
  textarea.focus();
  textarea.select();
  document.execCommand("copy");
  document.body.removeChild(textarea);
}
