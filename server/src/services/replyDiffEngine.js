// Deterministic client reply diff engine (pure JavaScript, zero LLM calls).
// Never mutates caller objects and never stores anything.
// Never logs raw request text, reply text, or PII data.

import { findUngroundedNumber, verifyQuote } from "./quoteVerifier.js";

export const MAX_BRIEF_ITEMS = 50;
export const MAX_BRIEF_CONTRADICTIONS = 20;
export const MAX_BRIEF_STRING_LENGTH = 1000;

function isPlainObject(value) {
  if (value === null || typeof value !== "object") return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function findOverlongString(value, path = "current_brief") {
  if (typeof value === "string") {
    return value.length > MAX_BRIEF_STRING_LENGTH ? path : null;
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      const hit = findOverlongString(value[i], `${path}[${i}]`);
      if (hit) return hit;
    }
    return null;
  }
  if (isPlainObject(value)) {
    for (const key of Object.keys(value)) {
      const hit = findOverlongString(value[key], `${path}.${key}`);
      if (hit) return hit;
    }
  }
  return null;
}

/**
 * Checks size bounds on current_brief to prevent token/CPU amplification.
 * Returns null if valid, or a human-readable error message otherwise.
 */
export function validateCurrentBriefBounds(currentBrief) {
  if (currentBrief.items.length > MAX_BRIEF_ITEMS) {
    return `current_brief.items must contain at most ${MAX_BRIEF_ITEMS} items.`;
  }
  if (currentBrief.contradictions.length > MAX_BRIEF_CONTRADICTIONS) {
    return `current_brief.contradictions must contain at most ${MAX_BRIEF_CONTRADICTIONS} contradictions.`;
  }
  const overlongPath = findOverlongString(currentBrief);
  if (overlongPath) {
    return `${overlongPath} must be at most ${MAX_BRIEF_STRING_LENGTH} characters.`;
  }
  return null;
}

/**
 * Recursively reserves literal placeholder-like tokens across any nested value
 * before masking begins on a multi-string request.
 */
export function reserveStringsDeep(value, masker) {
  if (typeof value === "string") {
    masker.reserve(value);
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      reserveStringsDeep(item, masker);
    }
    return;
  }
  if (isPlainObject(value)) {
    for (const key of Object.keys(value)) {
      reserveStringsDeep(value[key], masker);
    }
  }
}

/**
 * Recursively masks every string in a nested value using the given masker
 * instance, returning a fresh copy without mutating the input.
 */
export function maskStringsDeep(value, masker) {
  if (typeof value === "string") {
    return masker.mask(value).maskedText;
  }
  if (Array.isArray(value)) {
    return value.map((item) => maskStringsDeep(item, masker));
  }
  if (isPlainObject(value)) {
    const out = {};
    for (const key of Object.keys(value)) {
      out[key] = maskStringsDeep(value[key], masker);
    }
    return out;
  }
  return value;
}

function getMaxItemNumber(items) {
  let max = 0;
  for (const item of items) {
    const match = typeof item?.id === "string" ? /^item_(\d+)$/.exec(item.id) : null;
    if (match) {
      const n = Number(match[1]);
      if (n > max) max = n;
    }
  }
  return max;
}

/**
 * Builds verified ProposedDiff[] and a COPY of currentBrief.items with all
 * proposed diffs applied (for passing to /internal/contradictions and
 * computing readiness_if_all_accepted). Never mutates currentBrief.
 */
export function buildProposedDiffsAndCopy({
  updates,
  maskedCurrentBrief,
  replySource,
}) {
  const itemsById = new Map(
    maskedCurrentBrief.items.map((item) => [item.id, item])
  );
  const existingContradictionIds = new Set(
    maskedCurrentBrief.contradictions.map((c) => c.id)
  );

  // Deep copy of masked items so nothing in currentBrief is mutated.
  const itemsCopy = structuredClone(maskedCurrentBrief.items);
  const copyById = new Map(itemsCopy.map((item) => [item.id, item]));
  let nextItemNum = getMaxItemNumber(itemsCopy);

  const proposedDiffs = [];

  for (let i = 0; i < updates.length; i += 1) {
    const update = updates[i];
    const hasValidItemId =
      update.item_id !== null && itemsById.has(update.item_id);
    const resolvedItemId = hasValidItemId ? update.item_id : null;
    const oldValue = hasValidItemId
      ? itemsById.get(resolvedItemId).value
      : null;

    const match = verifyQuote(update.reply_quote, replySource);
    const verified = match !== null;

    // Reuse quoteVerifier's number-grounding guard: if new_value contains a
    // number that is not present in the matched reply_quote, downgrade status.
    const ungroundedNumber =
      verified && update.new_status === "confirmed"
        ? findUngroundedNumber("", update.new_value, match.source_quote)
        : null;
    const newStatus =
      verified && ungroundedNumber === null ? update.new_status : "unclear";

    const downgradeReason = !verified
      ? "Reply quote not found verbatim in client reply."
      : ungroundedNumber !== null
        ? `Number '${ungroundedNumber}' in new_value is not present in reply_quote.`
        : null;

    const resolvesContradictionIds = Array.isArray(
      update.resolves_contradiction_ids
    )
      ? update.resolves_contradiction_ids.filter((id) =>
          existingContradictionIds.has(id)
        )
      : [];

    const diff = {
      id: `diff_${i + 1}`,
      item_id: resolvedItemId,
      category: update.category,
      field: update.field,
      old_value: oldValue,
      new_value: update.new_value,
      new_status: newStatus,
      reply_quote: verified ? match.source_quote : update.reply_quote,
      start_idx: verified ? match.start_idx : null,
      end_idx: verified ? match.end_idx : null,
      verified_by_code: verified,
      resolves_contradiction_ids: resolvesContradictionIds,
      user_decision: "pending",
    };
    proposedDiffs.push(diff);

    // Apply to masked COPY for the subsequent /internal/contradictions call
    // (keep reply_quote masked so zero raw PII goes to Python).
    if (resolvedItemId !== null) {
      const target = copyById.get(resolvedItemId);
      target.status = newStatus;
      target.value = update.new_value;
      target.source_quote = update.reply_quote;
      target.start_idx = diff.start_idx;
      target.end_idx = diff.end_idx;
      target.verified_by_code = verified;
      target.downgrade_reason = downgradeReason;
      target.edited_by_user = false;
    } else {
      nextItemNum += 1;
      const newItemId = `item_${nextItemNum}`;
      const newItem = {
        id: newItemId,
        category: update.category,
        label: update.field,
        status: newStatus,
        value: update.new_value,
        source_quote: update.reply_quote,
        note: null,
        start_idx: diff.start_idx,
        end_idx: diff.end_idx,
        verified_by_code: verified,
        downgrade_reason: downgradeReason,
        edited_by_user: false,
      };
      itemsCopy.push(newItem);
      copyById.set(newItemId, newItem);
    }
  }

  return { proposedDiffs, itemsCopy };
}

export function computeReadiness(items, questions) {
  return {
    readiness_confirmed: items.filter((item) => item.status === "confirmed")
      .length,
    readiness_total: items.length,
    high_impact_blockers: questions.filter((q) => q.impact === "high").length,
  };
}
