// Deterministic quote verifier (pure JavaScript, zero LLM calls).
// Core rule: No Proof, No Confirm.
//
// Known limitation: substring matching proves the quoted words exist verbatim
// in the source text, NOT that the surrounding sentence affirms them
// (e.g. in "I do not need a blog", the quote "need a blog" still matches).
//
// Never logs raw request text, reply text, or PII data.

const CURLY_TO_STRAIGHT = new Map([
  ["\u2018", "'"], // ‘
  ["\u2019", "'"], // ’
  ["\u201A", "'"], // ‚
  ["\u201B", "'"], // ‛
  ["\u2032", "'"], // ′
  ["\u201C", '"'], // “
  ["\u201D", '"'], // ”
  ["\u201E", '"'], // „
  ["\u201F", '"'], // ‟
  ["\u2033", '"'], // ″
]);

const WHITESPACE_CHAR = /\s/;
const WORD_CHAR = /[\p{L}\p{N}_]/u;
const NUMBER_TOKEN_REGEX = /\d+(?:[.,]\d+)*/g;

function normalizeChar(ch) {
  return CURLY_TO_STRAIGHT.get(ch) ?? ch;
}

/**
 * Normalizes case, repeated whitespace, and curly quotes while building a
 * character-by-character UTF-16 index map back to the input string.
 * Safe when lowercasing changes string length (e.g. Turkish İ -> i + U+0307)
 * and when text contains surrogate pairs (e.g. emoji).
 */
export function normalizeWithMap(input, { trim = false } = {}) {
  let normalized = "";
  const starts = [];
  const ends = [];

  let i = 0;
  let inWhitespace = false;
  let wsStart = 0;
  let wsEnd = 0;

  while (i < input.length) {
    const codePoint = input.codePointAt(i);
    const rawLen = codePoint > 0xffff ? 2 : 1;
    const raw = input.slice(i, i + rawLen);

    if (WHITESPACE_CHAR.test(raw)) {
      if (!inWhitespace) {
        inWhitespace = true;
        wsStart = i;
      }
      wsEnd = i + rawLen;
      i += rawLen;
      continue;
    }

    if (inWhitespace) {
      if (!trim || normalized.length > 0) {
        normalized += " ";
        starts.push(wsStart);
        ends.push(wsEnd);
      }
      inWhitespace = false;
    }

    const folded = normalizeChar(raw).toLowerCase();
    for (let k = 0; k < folded.length; k += 1) {
      normalized += folded[k];
      starts.push(i);
      ends.push(i + rawLen);
    }

    i += rawLen;
  }

  if (inWhitespace && !trim) {
    normalized += " ";
    starts.push(wsStart);
    ends.push(wsEnd);
  }

  return { normalized, starts, ends };
}

function getPrevCodePointChar(str, index) {
  if (index <= 0) return "";
  const code = str.charCodeAt(index - 1);
  if (code >= 0xdc00 && code <= 0xdfff && index >= 2) {
    const high = str.charCodeAt(index - 2);
    if (high >= 0xd800 && high <= 0xdbff) {
      return str.slice(index - 2, index);
    }
  }
  return str[index - 1];
}

function getNextCodePointChar(str, index) {
  if (index >= str.length) return "";
  const cp = str.codePointAt(index);
  return str.slice(index, index + (cp > 0xffff ? 2 : 1));
}

function hasWordBoundaries(normText, start, end, normQuote) {
  const firstChar = getNextCodePointChar(normQuote, 0);
  if (WORD_CHAR.test(firstChar) && start > 0) {
    const prevChar = getPrevCodePointChar(normText, start);
    if (WORD_CHAR.test(prevChar)) {
      return false;
    }
  }

  const lastChar = getPrevCodePointChar(normQuote, normQuote.length);
  if (WORD_CHAR.test(lastChar) && end < normText.length) {
    const nextChar = getNextCodePointChar(normText, end);
    if (WORD_CHAR.test(nextChar)) {
      return false;
    }
  }

  return true;
}

/**
 * Maps a UTF-16 range [maskedStart, maskedEnd) in masked text back to the
 * original unmasked text. If either edge touches a placeholder replacement,
 * the range expands to cover the whole original value.
 */
export function mapMaskedRangeToOriginal(
  maskedStart,
  maskedEnd,
  replacements = []
) {
  const sorted = [...replacements].sort((a, b) => a.maskedStart - b.maskedStart);

  let origStart = null;
  let startDelta = 0;

  for (const r of sorted) {
    if (maskedStart >= r.maskedStart && maskedStart < r.maskedEnd) {
      origStart = r.originalStart;
      break;
    }
    if (r.maskedEnd <= maskedStart) {
      startDelta += r.originalEnd - r.originalStart - (r.maskedEnd - r.maskedStart);
    }
  }
  if (origStart === null) {
    origStart = maskedStart + startDelta;
  }

  let origEnd = null;
  let endDelta = 0;

  for (const r of sorted) {
    if (maskedEnd > r.maskedStart && maskedEnd <= r.maskedEnd) {
      origEnd = r.originalEnd;
      break;
    }
    if (r.maskedEnd <= maskedEnd) {
      endDelta += r.originalEnd - r.originalStart - (r.maskedEnd - r.maskedStart);
    }
  }
  if (origEnd === null) {
    origEnd = maskedEnd + endDelta;
  }

  return { start: origStart, end: origEnd };
}

function extractNumbers(text) {
  if (typeof text !== "string" || text.length === 0) return new Set();
  // Ignore synthetic placeholder counter digits (e.g. "1" in "[PHONE_1]").
  const withoutPlaceholders = text.replace(/\[(?:EMAIL|PHONE|URL)_\d+\]/g, "");
  const matches = withoutPlaceholders.match(NUMBER_TOKEN_REGEX) || [];
  // Normalize thousand-separator commas so "50,000" matches "50000".
  return new Set(matches.map((n) => n.replaceAll(",", "")));
}

export function findUngroundedNumber(label, value, quoteSlice) {
  const quoteNumbers = extractNumbers(quoteSlice);
  const candidateNumbers = [
    ...extractNumbers(label),
    ...extractNumbers(value),
  ];
  for (const num of candidateNumbers) {
    if (!quoteNumbers.has(num)) {
      return num;
    }
  }
  return null;
}

/**
 * Verifies a single quote against maskedText and returns exact UTF-16 offsets
 * and original slice from originalText, or null if unmatched.
 */
export function verifyQuote(
  quote,
  { originalText, maskedText = originalText, replacements = [] }
) {
  if (typeof quote !== "string" || quote.trim().length === 0) {
    return null;
  }

  const { normalized: normQuote } = normalizeWithMap(quote, { trim: true });
  if (normQuote.length === 0) {
    return null;
  }

  const { normalized: normText, starts, ends } = normalizeWithMap(maskedText, {
    trim: false,
  });

  let searchFrom = 0;
  while (searchFrom <= normText.length - normQuote.length) {
    const idx = normText.indexOf(normQuote, searchFrom);
    if (idx === -1) {
      return null;
    }
    const endIdx = idx + normQuote.length;
    if (hasWordBoundaries(normText, idx, endIdx, normQuote)) {
      const maskedStart = starts[idx];
      const maskedEnd = ends[endIdx - 1];
      const { start, end } = mapMaskedRangeToOriginal(
        maskedStart,
        maskedEnd,
        replacements
      );
      return {
        start_idx: start,
        end_idx: end,
        source_quote: originalText.slice(start, end),
      };
    }
    searchFrom = idx + 1;
  }

  return null;
}

/**
 * Verifies a single ProposedItem and returns a contract-compliant ExtractedItem.
 */
export function verifyItem(
  item,
  { id, originalText, maskedText = originalText, replacements = [] }
) {
  const base = {
    id,
    category: item.category,
    label: item.label,
    note: item.note ?? null,
    edited_by_user: false,
  };

  if (item.status === "missing") {
    return {
      ...base,
      status: "missing",
      value: null,
      source_quote: null,
      start_idx: null,
      end_idx: null,
      verified_by_code: false,
      downgrade_reason: null,
    };
  }

  const hasQuote =
    typeof item.source_quote === "string" && item.source_quote.trim().length > 0;
  const match = hasQuote
    ? verifyQuote(item.source_quote, { originalText, maskedText, replacements })
    : null;

  if (!match) {
    return {
      ...base,
      status: "unclear",
      value: null,
      source_quote: item.source_quote ?? null,
      start_idx: null,
      end_idx: null,
      verified_by_code: false,
      downgrade_reason: hasQuote
        ? "Quote not found verbatim in original request."
        : "Missing supporting quote.",
    };
  }

  if (item.status === "confirmed") {
    const resolvedValue =
      typeof item.value === "string" && item.value.length > 0
        ? item.value
        : item.label;

    const ungrounded = findUngroundedNumber(
      item.label,
      resolvedValue,
      match.source_quote
    );
    if (ungrounded !== null) {
      return {
        ...base,
        status: "unclear",
        value: null,
        source_quote: match.source_quote,
        start_idx: null,
        end_idx: null,
        verified_by_code: false,
        downgrade_reason: `Number '${ungrounded}' in label or value is not present in the supporting quote.`,
      };
    }

    return {
      ...base,
      status: "confirmed",
      value: resolvedValue,
      source_quote: match.source_quote,
      start_idx: match.start_idx,
      end_idx: match.end_idx,
      verified_by_code: true,
      downgrade_reason: null,
    };
  }

  // status === "unclear" with a verified supporting quote
  return {
    ...base,
    status: "unclear",
    value: item.value ?? null,
    source_quote: match.source_quote,
    start_idx: match.start_idx,
    end_idx: match.end_idx,
    verified_by_code: true,
    downgrade_reason: null,
  };
}

/**
 * Verifies an array of ProposedItem[] and assigns sequential ids (item_1, item_2...).
 */
export function verifyItems(
  items,
  { originalText, maskedText = originalText, replacements = [] }
) {
  return items.map((item, idx) =>
    verifyItem(item, {
      id: `item_${idx + 1}`,
      originalText,
      maskedText,
      replacements,
    })
  );
}

function contradictionPairKey(sourceA, quoteA, sourceB, quoteB) {
  const normA = normalizeWithMap(quoteA, { trim: true }).normalized;
  const normB = normalizeWithMap(quoteB, { trim: true }).normalized;
  return [`${sourceA}:${normA}`, `${sourceB}:${normB}`].sort().join("\0");
}

function getMaxNumericSuffix(items, prefix) {
  const pattern = new RegExp(`^${prefix}(\\d+)$`);
  let max = 0;
  for (const item of items) {
    const match = typeof item?.id === "string" ? pattern.exec(item.id) : null;
    if (match) {
      const num = Number(match[1]);
      if (num > max) max = num;
    }
  }
  return max;
}

/**
 * Verifies proposed contradictions (both quotes) and maps proposed questions
 * using the original 0-based contradiction index BEFORE filtering.
 *
 * Reusable by both /api/analyze and /api/reply-update.
 * - Unverified contradictions are dropped; only new survivors receive IDs
 *   numbered after the highest existing contra_N ID.
 * - A contradiction repeating an existing quote pair (symmetrically, after
 *   normalization) keeps its existing ID in indexToContradictionId and is NOT
 *   returned as new.
 * - Questions referencing a dropped or out-of-range contradiction_index are dropped.
 * - Questions with contradiction_index === null are kept with contradiction_id: null.
 * - Surviving questions receive sequential IDs (q_1...) and unknown item_ids are removed.
 */
export function verifyContradictionsAndQuestions({
  proposedContradictions = [],
  proposedQuestions = [],
  sources,
  validItemIds,
  existingContradictions = [],
  contradictionIdOffset,
  questionIdOffset = 0,
}) {
  const existingPairToId = new Map();
  for (const existing of existingContradictions) {
    const key = contradictionPairKey(
      existing.source_a,
      existing.quote_a,
      existing.source_b,
      existing.quote_b
    );
    existingPairToId.set(key, existing.id);
  }

  const baseContraOffset =
    contradictionIdOffset !== undefined
      ? contradictionIdOffset
      : getMaxNumericSuffix(existingContradictions, "contra_");

  const contradictions = [];
  const indexToContradictionId = new Map();

  for (let originalIdx = 0; originalIdx < proposedContradictions.length; originalIdx += 1) {
    const contra = proposedContradictions[originalIdx];
    const srcA = sources[contra.source_a];
    const srcB = sources[contra.source_b];
    if (!srcA || !srcB) continue;

    const matchA = verifyQuote(contra.quote_a, srcA);
    const matchB = verifyQuote(contra.quote_b, srcB);
    if (!matchA || !matchB) continue;

    const pairKey = contradictionPairKey(
      contra.source_a,
      matchA.source_quote,
      contra.source_b,
      matchB.source_quote
    );
    if (existingPairToId.has(pairKey)) {
      indexToContradictionId.set(originalIdx, existingPairToId.get(pairKey));
      continue;
    }

    const id = `contra_${baseContraOffset + contradictions.length + 1}`;
    indexToContradictionId.set(originalIdx, id);
    existingPairToId.set(pairKey, id);

    contradictions.push({
      id,
      quote_a: matchA.source_quote,
      source_a: contra.source_a,
      start_a: matchA.start_idx,
      end_a: matchA.end_idx,
      quote_b: matchB.source_quote,
      source_b: contra.source_b,
      start_b: matchB.start_idx,
      end_b: matchB.end_idx,
      explanation: contra.explanation,
      verified_both_quotes: true,
      user_decision: "pending",
    });
  }

  const allowedIds = validItemIds instanceof Set ? validItemIds : null;
  const questions = [];

  for (const proposed of proposedQuestions) {
    let contradictionId = null;

    if (proposed.contradiction_index !== null) {
      const mapped = indexToContradictionId.get(proposed.contradiction_index);
      if (!mapped) {
        continue;
      }
      contradictionId = mapped;
    }

    const filteredItemIds = allowedIds
      ? proposed.item_ids.filter((itemId) => allowedIds.has(itemId))
      : [...proposed.item_ids];

    questions.push({
      id: `q_${questionIdOffset + questions.length + 1}`,
      text: proposed.text,
      impact: proposed.impact,
      rationale: proposed.rationale,
      item_ids: filteredItemIds,
      contradiction_id: contradictionId,
    });
  }

  return { contradictions, questions, indexToContradictionId };
}

/**
 * Verifies both quotes of each ProposedContradiction against their declared source
 * ("original" or "reply"). Unverified contradictions are dropped per Contract Rule 6.
 */
export function verifyContradictions(proposedContradictions, sources) {
  return verifyContradictionsAndQuestions({
    proposedContradictions,
    proposedQuestions: [],
    sources,
  }).contradictions;
}
