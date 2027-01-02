# BriefReady `server/` — Implementation Context

Owner: **Ayush Nirmal** (Backend, Verification Engine & Security Lead)
Source of truth: `ai-context/ayush.md`, `contracts/api-contract.md`, `contracts/extraction.schema.json`, `contracts/samples/`

> **Rule reminder:** Edit only inside `server/`. Never edit `ai-service/`, `frontend/`, `eval/`, or `contracts/` (changes to `contracts/` require all 4 approvals). Never log raw request text, reply text, or PII restoration maps. Disclose AI-generated code in `docs/contributions.md`.

---

## Core Principle

**Python proposes; Node verifies.**
Rule: **No Proof, No Confirm.**
Verification (`piiMasker.js`, `quoteVerifier.js`, `replyDiffEngine.js`) is **100% deterministic** — no LLM calls inside these modules.

## Dependencies

- Existing: `express` (`^5.3.0`, ESM `"type": "module"`), devDependency `nodemon` (`^3.1.15`).
- Added (explicitly requested): `ajv` (`Ajv2020` from `ajv/dist/2020.js`, `strict: false`), `ajv-formats`, and `express-rate-limit` (named `{ rateLimit }` export).
- **No `cors` / `dotenv` / test-runner dependencies added.** Use built-ins:
  - Custom zero-dep CORS middleware (`server/src/middleware/cors.js`, exact match on `FRONTEND_ORIGIN`)
  - `fetch` + `AbortSignal.timeout` (internal Python calls)
  - `node:test` + `node:assert/strict` (unit & route tests)

## Runtime

- Verified with Node.js `v26.15.1` (`/home/ayush/.nvm/versions/node/v26.15.1/bin/node`).
- `server/package.json` scripts: `test` (`node --test`), `dev` (`nodemon server.js`), `start` (`node server.js`).

## Contract v1 Summary

### Public Endpoints (Node.js)

| Method & Path | Request | Response |
| :--- | :--- | :--- |
| `GET /api/health` | none | `200 { "status": "ok", "model_configured": boolean, "version": "0.1.0" }` *(implemented)* |
| `POST /api/analyze` | `AnalyzeRequest` (`{ text }`, 1–5000 chars) | `200 AnalyzeResponse` *(full pipeline: mask → `/internal/extract` → verify items → `/internal/contradictions` → verify contradictions & map questions → readiness → restore → validate)* |
| `POST /api/reply-update` | `ReplyUpdateRequest` (`{ original_text, current_brief, reply_text }`) | `200 ReplyUpdateResponse` *(implemented: validate both texts & schema → mask original, reply & current_brief with same masker → `/internal/reply-extract` → verify quotes & apply diffs to copy → `/internal/contradictions` → dedup & reuse mapping → readiness → restore → validate)* |
| `POST /api/export-pdf` | `{ items, contradictions, change_log }` | `200 application/pdf` *(planned)* |

*(Removed earlier non-contract `/api/health/live` and `/api/health/ready` probes; only contract endpoint `GET /api/health` is mounted.)*

### Internal Endpoints (Python — `X-Internal-Secret` header required)

All text sent to Python is already PII-masked.

| Path | Request | Response |
| :--- | :--- | :--- |
| `POST /internal/extract` | `{ masked_text }` | `{ items: ProposedItem[] }` |
| `POST /internal/contradictions` | `{ masked_text, items: ExtractedItem[], masked_reply? }` | `{ contradictions: ProposedContradiction[], questions: ProposedQuestion[] }` |
| `POST /internal/reply-extract` | `{ masked_reply, items: ExtractedItem[] }` | `{ updates: [{ item_id, category, field, new_value, new_status, reply_quote }] }` |
| `POST /internal/pdf` | same as `/api/export-pdf` | `application/pdf` |

### Error Codes (`ErrorResponse`: `{ error: { code, message } }`)

| Code | HTTP | Trigger |
| :--- | :--- | :--- |
| `EMPTY_INPUT` | 400 | Empty or whitespace-only text |
| `INVALID_REQUEST` | 400 | Body does not match contract shape |
| `INPUT_TOO_LONG` | 413 | Over 5,000 characters |
| `RATE_LIMITED` | 429 | Too many requests |
| `AI_INVALID_OUTPUT` | 502 | Still invalid after 1 repair retry |
| `AI_UNAVAILABLE` | 503 | Python service or LLM unreachable |
| `AI_TIMEOUT` | 504 | AI call timed out |
| `INTERNAL_ERROR` | 500 | Anything else |

### Analyze Execution Order

1. Validate input (non-empty, `<= 5000` chars, valid body).
2. Mask PII (`emails` → `[EMAIL_1]`, `phones` → `[PHONE_1]`, `URLs` → `[URL_1]`). Keep restoration map in memory **for that request only**.
3. Call `POST /internal/extract` with `{ masked_text }`.
4. Deterministically verify every item quote against masked text, map UTF-16 offsets back to original (unmasked) text, assign Node-owned fields (`id`, `start_idx`, `end_idx`, `verified_by_code`, `downgrade_reason`, `edited_by_user: false`).
5. Call `POST /internal/contradictions` with `{ masked_text, items }`.
6. Deterministically verify **both** quotes on every proposed contradiction; drop unverified contradictions. Assign `id` and `user_decision: "pending"`.
7. Restore `[EMAIL_1]`-style placeholders in every returned string.
8. Compute readiness (`readiness_total = items.length`, `readiness_confirmed = count(status === "confirmed")`, `high_impact_blockers = count(questions with impact === "high")`) and respond.

### Critical Contract Rules

- **Offsets:** Point into original (unmasked) text, or `reply_text` when source is `"reply"`. `end_idx` is exclusive. Units are JS UTF-16 string indices.
- **Auto-Downgrade ("No Proof, No Confirm"):** A `confirmed` item whose quote is not found becomes `status: "unclear"`, `value: null`, `start_idx: null`, `end_idx: null`, `verified_by_code: false`, with a non-null `downgrade_reason`.
- **Missing items:** `value: null`, `source_quote: null`, `start_idx: null`, `end_idx: null`.
- **Unverified contradictions & questions:** Dropped by Node; never reach the UI. Node walks proposed contradictions by their **original 0-based index**, assigns `contra_1, contra_2...` only to survivors, maps `ProposedQuestion.contradiction_index` → `contradiction_id` (or `null`), drops questions pointing to dropped/out-of-range indexes, assigns `q_1, q_2...`, and removes unknown `item_ids`.
- **Reply updates:** Nothing mutates server-side (server stores nothing). A diff with `verified_by_code: false` MUST have `new_status: "unclear"`.
- **Known PII limitation:** Only emails, phone numbers, and URLs are masked — client names and other personal details are not.

## File Map & Status (All inside `server/`)

### Implemented ✅
- `server/server.js` — Calls `validateRequiredEnv()` (exits `1` with var names only on missing/invalid env), then `app.listen(config.port)`.
- `server/.env.example` — Server env template (`PORT`, `NODE_ENV`, `APP_VERSION`, `TRUST_PROXY`, `FRONTEND_ORIGIN`, `AI_SERVICE_URL`, `INTERNAL_API_SECRET`, `MAX_INPUT_CHARS`, `REQUEST_TIMEOUT_MS`, `RATE_LIMIT_WINDOW_MS`, `RATE_LIMIT_MAX_REQUESTS`, optional `LLM_API_KEY`).
- `server/src/app.js` — Exports `createApp(overrides)` and default `app` (`x-powered-by` disabled, `X-Content-Type-Options: nosniff`, `trust proxy` set from `TRUST_PROXY` default `1`, CORS, `express.json({ limit: "200kb" })`, `/api` router, single `errorHandler`).
- `server/src/config/env.js` — Reads all env vars (incl. `TRUST_PROXY`, `RATE_LIMIT_WINDOW_MS`, `RATE_LIMIT_MAX_REQUESTS`) and exports `validateRequiredEnv(env)` (checks `FRONTEND_ORIGIN`, `AI_SERVICE_URL`, `INTERNAL_API_SECRET`, requiring `>= 32` chars when `NODE_ENV=production`).
- `server/src/middleware/rateLimit.js` — `express-rate-limit` per-IP limiter on POST routes (`429 RATE_LIMITED` `ErrorResponse`, `GET /api/health` excluded).
- `server/tests/hardening.test.js` — 3 tests passing (`3 pass, 0 fail`): `validateRequiredEnv`, non-zero startup exit, and `429 RATE_LIMITED` + `trust proxy` `X-Forwarded-For` isolation.
- `server/src/config/validator.js` — Loads `contracts/extraction.schema.json` using `Ajv2020` (`ajv/dist/2020.js`), `ajv-formats`, `strict: false`; exports `validateAnalyzeRequest`, `validateAnalyzeResponse`, `validateReplyUpdateRequest`, `validateReplyUpdateResponse`, `validateErrorResponse`, `validateProposedItem`, `validateProposedContradiction`, `validateProposedQuestion`, `validateCategory`, `validateInternalExtractResponse`, `validateInternalContradictionsResponse`, and `validateInternalReplyExtractResponse`.
- `server/src/middleware/cors.js` — Exact-match CORS allowlist limited to `FRONTEND_ORIGIN`, sets `Vary: Origin`, `204` for allowed `OPTIONS` preflight, `403` without `Access-Control-Allow-Origin` for disallowed origins.
- `server/src/middleware/errors.js` — Single `errorHandler` producing contract `ErrorResponse` (`{ error: { code, message } }`), handling malformed JSON (`400 INVALID_REQUEST`), oversized body `> 200kb` (`413 INPUT_TOO_LONG`), `AppError`, and `500 INTERNAL_ERROR`. Never logs request text, reply text, or PII.
- `server/src/routes/api.js` —
  - `GET /api/health`
  - `POST /api/analyze` — validates in exact order (`INVALID_REQUEST` → `EMPTY_INPUT` → `INPUT_TOO_LONG` → `AnalyzeRequest` Ajv schema), masks PII, calls `aiClient.extract(maskedText)`, verifies items & keeps masked copies (`maskedItemsForLaterAi`), calls `aiClient.contradictions({ masked_text, items: maskedItemsForLaterAi })`, runs `verifyContradictionsAndQuestions(...)`, computes readiness **after filtering**, restores placeholders ONLY right before responding, and validates final output against `AnalyzeResponse`.
  - `POST /api/reply-update` — validates both texts & `ReplyUpdateRequest` schema, reserves & masks `original_text`, `reply_text`, and every string in `current_brief` with the same masker, calls `aiClient.replyExtract`, runs `buildProposedDiffsAndCopy`, calls `aiClient.contradictions` with the copy + `masked_reply`, reuses `verifyContradictionsAndQuestions` with `existingContradictions: body.current_brief.contradictions` (unmasked in-memory for accurate PII quote-pair dedup, never sent to Python), computes `readiness_if_all_accepted`, restores placeholders only just before responding, and validates `ReplyUpdateResponse`.
- `server/src/services/replyDiffEngine.js` — Pure JS deterministic diff engine: `validateCurrentBriefBounds` (max 50 items, 20 contradictions, 1000-char strings), `reserveStringsDeep`, `maskStringsDeep`, `buildProposedDiffsAndCopy` (unmatched `reply_quote` → `unclear` + `verified_by_code: false`; reuses `findUngroundedNumber` on `new_value` vs `reply_quote` → `unclear` if a number is missing; Node sets `old_value` from `current_brief`; unknown `item_id` → `null`; filters `resolves_contradiction_ids` to existing IDs; applies diffs to a deep copy), and `computeReadiness`.
- `server/src/services/aiClient.js` — Built-in `fetch` client with `AbortSignal.timeout(15000)` and `X-Internal-Secret` header; implements `extract`, `contradictions`, and `replyExtract`; maps timeout → `504 AI_TIMEOUT`, connection error or non-502 error status (incl. 5xx) → `503 AI_UNAVAILABLE`, `502` / invalid JSON / schema mismatch → `502 AI_INVALID_OUTPUT`.
- `server/tests/aiClient.test.js` — 6 tests passing (`6 pass, 0 fail`).
- `server/tests/api.test.js` — 20 tests passing (`20 pass, 0 fail`).
- `server/tests/contradictionMapping.test.js` — 1 integration test passing (`1 pass, 0 fail`).
- `server/tests/replyUpdate.test.js` — 6 tests passing (`6 pass, 0 fail`): full `reply-update-request.json` flow + readiness (`7/12`, `high_impact_blockers: 1`), unverified `reply_quote` forced to `unclear` + unknown `item_id` → `null`, PII-safe masking + symmetric contradiction dedup + numbering after highest existing ID (`contra_5` → `contra_6`), validation order for both texts, ungrounded number in `new_value` (`"launch by March"` vs `"20 March 2027"` → `unclear`, `"20 February 2027"` → `confirmed`), and `current_brief` bounds (51 items / 21 contradictions / 1001-char string rejected, 50 / 20 / 1000 accepted).
- `server/src/services/piiMasker.js` — Deterministic per-request `createPiiMasker()` factory:
  - Priority-ordered masking: URL → email → international phone (`+`, 7–15 digits) → Indian 10-digit mobile (`[6-9]`, optional `+91`, spaces or hyphens).
  - Balances trailing `)` and `]` in URLs; trims trailing sentence punctuation.
  - Continuing numbering across multiple `mask()` calls on the same instance; reuses placeholder for identical `(type, original)` pairs.
  - Returns `{ maskedText, replacements }` with exact UTF-16 `originalStart`/`originalEnd` and `maskedStart`/`maskedEnd` offsets.
  - Collision protection: automatically reserves user-typed `/\[(EMAIL|PHONE|URL)_\d+\]/g` tokens in each `mask()` call (plus optional `reserve(text)` up front across multiple strings).
  - `restore(anyObject)`: single-pass immutable recursive restoration (never double-restores; never mutates input; handles circular refs).
  - Known limitation: client names and other personal details are NOT masked.
- `server/tests/piiMasker.test.js` — 13 tests passing (`13 pass, 0 fail`): URLs, emails, Indian & international phones, non-masked false positives (`20-02-2027`, `20 February 2027`, `Rs 50,000`, `version 1.2.3`, 11-digit IDs), multi-string numbering, placeholder reuse, collision avoidance, `reserve()`, deep immutable `restore()`, double-restore safety, emoji UTF-16 offsets, and no partial masking inside URLs/emails.
- `server/src/services/quoteVerifier.js` — Pure JS deterministic verifier (zero LLM calls):
  - `normalizeWithMap(input, { trim })`: normalizes case, repeated whitespace, and curly quotes (`‘’‚‛′“”„‟″`) character-by-character by code point, keeping exact UTF-16 start/end maps (safe for length-changing lowercasing like `İ → i\u0307` and emoji surrogate pairs).
  - Unicode word-boundary check (`'app'` does NOT match `'happy'`).
  - `mapMaskedRangeToOriginal(maskedStart, maskedEnd, replacements)`: maps UTF-16 offsets back to unmasked original text (`end_idx` exclusive); expands to cover the whole original value if either edge touches a placeholder.
  - `verifyQuote`, `verifyItem`, `verifyItems` (assigns `item_1...`), `verifyContradictionsAndQuestions` (reusable by reply loop: maps original 0-based `contradiction_index` → `contra_N`, deduplicates existing quote pairs symmetrically keeping existing IDs, numbers new ones after highest existing `contra_N`, drops invalid/out-of-range questions, assigns `q_N`, filters unknown `item_ids`, returns `{ contradictions, questions, indexToContradictionId }`), and `verifyContradictions` wrapper.
  - Matched `confirmed` item with null/empty value takes its `label`; sets `source_quote` to original slice and `verified_by_code: true`.
  - Unmatched quote (empty, missing, or altered): `status: "unclear"`, `value: null`, offsets `null`, `verified_by_code: false`, `downgrade_reason` set.
  - Extra number-grounding guard: if a `confirmed` item's `label` or `value` contains a number (comma-normalized) not present in the supporting quote, downgrades it to `unclear` with `downgrade_reason` (ignores synthetic placeholder index digits).
  - `missing` items: `value`, `source_quote`, `start_idx`, `end_idx` all `null`, `verified_by_code: false`.
  - Known limit documented: substring matching does NOT understand negation (e.g., `'need a blog'` still matches inside `'I do not need a blog'`).
- `server/tests/quoteVerifier.test.js` — 14 tests passing (`14 pass, 0 fail`): double spaces, curly quotes, emoji UTF-16 offsets, Turkish `İ` length-changing lowercase, word boundaries, phone before quote offset remapping, placeholder expansion, altered quote downgrade, empty/missing quote downgrade, number-grounding guard, missing items, dual-quote contradiction drop, sequential IDs, **3-contradiction middle-fail `contradiction_index` mapping + unknown `item_ids` removal**, and documented negation limit.

### Remaining / Planned ⏳
- Implement `POST /api/export-pdf` (optional).

## Open Notes / Heads-Up

- **Env var alignment complete:** Root `.env.example` and `docker-compose.yml` updated from `CORS_ORIGIN` → `FRONTEND_ORIGIN`.
- **Action for Lokesh (`ai-service/`):** `ai-service/` is still empty — confirm it reads `INTERNAL_API_SECRET` when implemented (`docker-compose.yml` already passes it).
- **Action for Prakhar (`frontend/`):** Warn users not to paste passwords/keys and to review each confirmed item (documented in `docs/testing.md`).
- **Deployment reminders:** Verify `TRUST_PROXY` so `req.ip` is the caller's address (not the proxy's), and use an `https://` `AI_SERVICE_URL` in production so `X-Internal-Secret` travels encrypted.
- **`contracts/samples/reply-update-request.json`** does not include `questions` inside `current_brief`. In `/api/reply-update`, `readiness_if_all_accepted.high_impact_blockers` uses open high-impact questions returned from `/internal/contradictions`.
- **Disclosures:** `docs/contributions.md` updated with Ayush's Round 2 work, `ajv`, `ajv-formats`, `express-rate-limit`, and AI-assistance entry.
- **Status:** Core backend + hardening complete with **63 tests passing** (`6` aiClient + `20` API + `1` contradictionMapping + `3` hardening + `13` piiMasker + `14` quoteVerifier + `6` replyUpdate). Remaining optional item: `POST /api/export-pdf`.
