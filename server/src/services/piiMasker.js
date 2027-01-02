// Deterministic pre-LLM PII masker.
// Masks ONLY: URLs, email addresses, and phone numbers (Indian 10-digit with
// optional +91, spaces or hyphens; international numbers starting with +).
// Known limitation: client names and other personal details are NOT masked.
//
// No LLM calls. Never logs raw text or replacement maps.

const PLACEHOLDER_TOKEN_REGEX = /\[(?:EMAIL|PHONE|URL)_\d+\]/g;

// Priority order: URL -> EMAIL -> PHONE (prevents partial matches inside URLs/emails).
const URL_REGEX = /\b(?:https?:\/\/|www\.)[^\s<>"']+/gi;
const EMAIL_REGEX =
  /(?<![A-Za-z0-9._%+-])[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}(?![A-Za-z0-9.-])/g;

// International phone starting with '+' (7 to 15 digits total, ITU-T E.164).
const INTL_PHONE_REGEX =
  /(?<![A-Za-z0-9+])\+(?:[ \t-]*\d){7,15}(?![A-Za-z0-9]|\.\d|-\d)/g;

// Indian 10-digit mobile number (starts with 6-9) with optional +91, spaces or hyphens.
const INDIAN_PHONE_REGEX =
  /(?<![A-Za-z0-9+.]|\d-)(?:\+91[ \t-]*)?[6-9](?:[ \t-]?\d){9}(?![A-Za-z0-9]|\.\d|-\d)/g;

const TRAILING_URL_PUNCTUATION = /[.,;:!?)\]}>'"]+$/;

function trimTrailingUrlPunctuation(raw) {
  let end = raw.length;
  while (end > 0) {
    const slice = raw.slice(0, end);
    const trimmed = slice.replace(TRAILING_URL_PUNCTUATION, "");
    if (trimmed.length === slice.length) {
      break;
    }
    // Keep a closing ')' or ']' when balanced by an opener inside the URL.
    if (
      slice.endsWith(")") &&
      (slice.match(/\(/g)?.length || 0) >= (slice.match(/\)/g)?.length || 0)
    ) {
      break;
    }
    if (
      slice.endsWith("]") &&
      (slice.match(/\[/g)?.length || 0) >= (slice.match(/\]/g)?.length || 0)
    ) {
      break;
    }
    end -= 1;
  }
  return raw.slice(0, end);
}

function collectNonOverlappingMatches(text) {
  const accepted = [];

  function overlapsExisting(start, end) {
    return accepted.some((m) => start < m.end && end > m.start);
  }

  function scan(regex, type, transform) {
    regex.lastIndex = 0;
    let match;
    while ((match = regex.exec(text)) !== null) {
      const raw = match[0];
      const value = transform ? transform(raw) : raw;
      if (!value) continue;
      const start = match.index;
      const end = start + value.length;
      if (!overlapsExisting(start, end)) {
        accepted.push({ type, value, start, end });
      }
    }
  }

  scan(URL_REGEX, "URL", trimTrailingUrlPunctuation);
  scan(EMAIL_REGEX, "EMAIL");
  scan(INTL_PHONE_REGEX, "PHONE", (raw) => raw.replace(/[ \t-]+$/, ""));
  scan(INDIAN_PHONE_REGEX, "PHONE");

  accepted.sort((a, b) => a.start - b.start);
  return accepted;
}

function isPlainObject(value) {
  if (value === null || typeof value !== "object") return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

/**
 * Creates a single per-request PII masker instance.
 * Numbering continues across multiple mask() calls on the same instance.
 * Call reserve(text) up front when masking multiple strings that could
 * contain literal placeholder-like tokens matching an earlier call.
 */
export function createPiiMasker() {
  const counters = { URL: 0, EMAIL: 0, PHONE: 0 };
  const reservedPlaceholders = new Set();
  const valueToPlaceholder = new Map();
  const placeholderToOriginal = new Map();
  const allReplacements = [];

  function reserve(text) {
    if (typeof text !== "string" || text.length === 0) return;
    PLACEHOLDER_TOKEN_REGEX.lastIndex = 0;
    let match;
    while ((match = PLACEHOLDER_TOKEN_REGEX.exec(text)) !== null) {
      reservedPlaceholders.add(match[0]);
    }
  }

  function getOrCreatePlaceholder(type, original) {
    const key = `${type}\0${original}`;
    if (valueToPlaceholder.has(key)) {
      return valueToPlaceholder.get(key);
    }

    let candidate;
    do {
      counters[type] += 1;
      candidate = `[${type}_${counters[type]}]`;
    } while (
      reservedPlaceholders.has(candidate) ||
      placeholderToOriginal.has(candidate)
    );

    valueToPlaceholder.set(key, candidate);
    placeholderToOriginal.set(candidate, original);
    return candidate;
  }

  function mask(text) {
    if (typeof text !== "string") {
      throw new TypeError("piiMasker.mask() expects a string.");
    }

    // Reserve any placeholder-like tokens typed by the user in this string
    // so newly generated placeholders never collide with them.
    reserve(text);

    const matches = collectNonOverlappingMatches(text);
    if (matches.length === 0) {
      return { maskedText: text, replacements: [] };
    }

    let maskedText = "";
    let cursor = 0;
    const replacements = [];

    for (const match of matches) {
      maskedText += text.slice(cursor, match.start);
      const placeholder = getOrCreatePlaceholder(match.type, match.value);
      const maskedStart = maskedText.length;
      maskedText += placeholder;
      const maskedEnd = maskedText.length;

      const entry = {
        type: match.type,
        placeholder,
        original: match.value,
        originalStart: match.start,
        originalEnd: match.end,
        maskedStart,
        maskedEnd,
      };
      replacements.push(entry);
      allReplacements.push(entry);

      cursor = match.end;
    }

    maskedText += text.slice(cursor);
    return { maskedText, replacements };
  }

  function restoreString(str) {
    if (placeholderToOriginal.size === 0) return str;
    return str.replace(PLACEHOLDER_TOKEN_REGEX, (token) =>
      placeholderToOriginal.has(token) ? placeholderToOriginal.get(token) : token
    );
  }

  function restore(value, seen = new WeakMap()) {
    if (typeof value === "string") {
      return restoreString(value);
    }
    if (value === null || typeof value !== "object") {
      return value;
    }
    if (seen.has(value)) {
      return seen.get(value);
    }
    if (Array.isArray(value)) {
      const out = [];
      seen.set(value, out);
      for (const item of value) {
        out.push(restore(item, seen));
      }
      return out;
    }
    if (isPlainObject(value)) {
      const out = {};
      seen.set(value, out);
      for (const key of Object.keys(value)) {
        out[key] = restore(value[key], seen);
      }
      return out;
    }
    return value;
  }

  function getReplacements() {
    return allReplacements.map((r) => ({ ...r }));
  }

  return {
    reserve,
    mask,
    restore,
    getReplacements,
  };
}
