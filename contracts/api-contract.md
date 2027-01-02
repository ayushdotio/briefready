# BriefReady API contract v1

Shapes are defined in `extraction.schema.json` (`$defs`). Examples are in `samples/`.
Changing this folder needs approval from all four members.

## Public API (Node.js, called by the frontend)

All bodies are JSON unless noted. The server stores nothing.

| Method and path | Request | Success response |
|---|---|---|
| `POST /api/analyze` | `AnalyzeRequest` | 200 `AnalyzeResponse` |
| `POST /api/reply-update` | `ReplyUpdateRequest` | 200 `ReplyUpdateResponse` |
| `POST /api/export-pdf` (optional) | `{ items, contradictions, change_log }` | 200 `application/pdf` |
| `GET /api/health` | none | 200 `{ "status": "ok", "model_configured": true, "version": "0.1.0" }` |

## Errors (`ErrorResponse`)

| Code | HTTP | When |
|---|---|---|
| `EMPTY_INPUT` | 400 | Empty or whitespace-only text |
| `INVALID_REQUEST` | 400 | Body does not match the schema |
| `INPUT_TOO_LONG` | 413 | Over 5,000 characters |
| `RATE_LIMITED` | 429 | Too many requests |
| `AI_INVALID_OUTPUT` | 502 | Still invalid after one repair retry |
| `AI_UNAVAILABLE` | 503 | Python service or LLM unreachable |
| `AI_TIMEOUT` | 504 | AI call timed out |
| `INTERNAL_ERROR` | 500 | Anything else |

## Internal API (Python, called only by Node)

Every call needs the header `X-Internal-Secret`. All text sent here is already masked.

| Path | Request | Response |
|---|---|---|
| `POST /internal/extract` | `{ masked_text }` | `{ items: ProposedItem[] }` |
| `POST /internal/contradictions` | `{ masked_text, items: ExtractedItem[], masked_reply? }` | `{ contradictions: ProposedContradiction[], questions: ProposedQuestion[] }` |
| `POST /internal/reply-extract` | `{ masked_reply, items: ExtractedItem[] }` | `{ updates: [{ item_id, category, field, new_value, new_status, reply_quote }] }` |
| `POST /internal/pdf` | same as `/api/export-pdf` | `application/pdf` |

Order for analyze: mask, extract, verify quotes, contradictions and questions, verify contradiction quotes, respond.

## Rules

1. **Who sets what.** Python proposes. Only Node sets `id`, `contradiction_id`, `start_idx`, `end_idx`, `verified_by_code`, `downgrade_reason` and `user_decision`.
2. **Offsets** point into the original (unmasked) text, or the reply text when the source is `reply`. `end_idx` is exclusive. Units are JavaScript string indices (UTF-16). Python counts emoji differently, so `runner.py` must slice the UTF-16 encoding.
3. **Downgrade.** A confirmed item whose quote is not found becomes `unclear`, with null `value` and offsets, and a `downgrade_reason`. The UI must not show its `source_quote` as the client's words.
4. **Values.** The brief and checklist are built from `items`. A `missing` item, or an `unclear` item with no value, shows as "To be confirmed". An `unclear` item with a value (a partial answer) shows the value marked as still open.
5. **User edits** set `edited_by_user: true`. The UI labels these as edited and does not present the old quote as proof of the new value.
6. **Unverified contradictions** are dropped by Node and never reach the UI. Node maps each `ProposedQuestion.contradiction_index` (0-based position in the proposed contradictions list) to its assigned contradiction `id`, and drops questions whose contradiction fails verification or whose index is out of range.
7. **Reply updates** change nothing until the user accepts. A diff with `verified_by_code: false` must have `new_status: "unclear"`. The frontend applies accepted diffs and appends `ChangeLogEntry` records to localStorage.
8. **Placeholders.** Node restores `[EMAIL_1]`-style placeholders in every returned string, and masks again on each new request.
9. **Readiness.** `readiness_total` is the number of items, `readiness_confirmed` is the confirmed ones, and `high_impact_blockers` is the number of open high-impact questions.
