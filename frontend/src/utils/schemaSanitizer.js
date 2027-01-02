// Ensures objects sent back to POST /api/reply-update conform strictly to
// contracts/extraction.schema.json (which sets additionalProperties: false).

export function sanitizeItemForContract(item) {
  return {
    id: item.id,
    category: item.category,
    label: item.label,
    status: item.status,
    value: item.value ?? null,
    source_quote: item.source_quote ?? null,
    note: item.note ?? null,
    start_idx: typeof item.start_idx === "number" ? item.start_idx : null,
    end_idx: typeof item.end_idx === "number" ? item.end_idx : null,
    verified_by_code: Boolean(item.verified_by_code),
    downgrade_reason: item.downgrade_reason ?? null,
    edited_by_user: Boolean(item.edited_by_user),
  };
}

export function sanitizeContradictionForContract(contra) {
  return {
    id: contra.id,
    quote_a: contra.quote_a,
    source_a: contra.source_a,
    start_a: contra.start_a,
    end_a: contra.end_a,
    quote_b: contra.quote_b,
    source_b: contra.source_b,
    start_b: contra.start_b,
    end_b: contra.end_b,
    explanation: contra.explanation,
    verified_both_quotes: true,
    user_decision: contra.user_decision,
  };
}

export function buildCurrentBriefPayload(items, contradictions) {
  return {
    items: items.map(sanitizeItemForContract),
    contradictions: contradictions.map(sanitizeContradictionForContract),
  };
}
