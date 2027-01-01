# BriefReady API Architecture and Team Build Plan

Team Infinite Reboots, Round 2. For Lokesh, Ayush, Varad and Prakhar.

## 1. The short version

Build `POST /api/analyze` first, end to end, before any other feature. The API is plain REST with JSON. Node.js is the only thing the browser talks to. Python is a private helper that proposes; Node verifies.

```
Browser (React)
   |  /api/*
   v
Node.js + Express      validate, mask, verify, diff
   |  /internal/*  (shared secret, masked text only)
   v
Python FastAPI         extract, propose conflicts, phrase questions
   |
   v
LLM API
```

Exact field shapes live in `contracts/extraction.schema.json` and examples in `contracts/samples/`. If this doc and the contract disagree, fix one in a pull request that all four approve.

## 2. Public API (browser to Node)

| Endpoint | Sends | Gets back | Priority |
| --- | --- | --- | --- |
| `GET /api/health` | nothing | status, model configured, version | First |
| `POST /api/analyze` | `{ text }`, up to 5,000 characters | items, contradictions, questions, readiness counts | Core |
| `POST /api/reply-update` | `{ original_text, current_brief, reply_text }` | proposed diffs, new contradictions, readiness if accepted | After core |
| `POST /api/export-pdf` | items, contradictions, change log | PDF file | Optional, last |

The server stores nothing. The brief and change history stay in the browser.

## 3. Internal API (Node to Python)

Every call carries the `X-Internal-Secret` header.

| Endpoint | Sends | Gets back |
| --- | --- | --- |
| `POST /internal/extract` | masked text | proposed items |
| `POST /internal/contradictions` | masked text, verified items, optional masked reply | proposed contradictions, questions |
| `POST /internal/reply-extract` | masked reply, items | proposed updates |
| `POST /internal/pdf` | same as export | PDF file |

## 4. What happens during one analyze request

1. Node rejects invalid, empty or over-limit input.
2. Node masks emails, phone numbers and URLs.
3. Node calls `/internal/extract`.
4. Node verifies each quote, adds IDs and positions, and downgrades unmatched confirmed items to unclear.
5. Node calls `/internal/contradictions`.
6. Node checks both quotes of each contradiction and drops any that fail.
7. Node restores the masked values and responds.

## 5. Errors

Every error has the shape `{ error: { code, message } }`.

| Code | HTTP | When |
| --- | --- | --- |
| `EMPTY_INPUT` | 400 | Empty or whitespace-only text |
| `INVALID_REQUEST` | 400 | Body does not match the schema |
| `INPUT_TOO_LONG` | 413 | Over 5,000 characters |
| `RATE_LIMITED` | 429 | Too many requests |
| `AI_INVALID_OUTPUT` | 502 | Still invalid after one repair retry |
| `AI_UNAVAILABLE` | 503 | Python or the LLM is unreachable |
| `AI_TIMEOUT` | 504 | AI call timed out |
| `INTERNAL_ERROR` | 500 | Anything else |

The frontend keeps the pasted text on screen after any error.

## 6. Build order

Move to the next milestone only when the exit check passes.

| Milestone | Work | Exit check |
| --- | --- | --- |
| M0: Skeleton | Repo, branches, both health routes, deploy | Deployed Node can reach deployed Python |
| M1: Stub | `/api/analyze` returns the sample response | UI shows items from the deployed API |
| M2: Real extraction | Masking, LLM call, quote verification | A pasted message gives real, verified items |
| M3: Conflicts and questions | Contradiction and question pass | The sample one-page conflict is flagged |
| M4: Reply loop | Reply extraction, diffs, accept or reject, history | Nothing changes until the user accepts |
| M5: Harden | Golden tests, error states, timeouts | Results recorded in `docs/testing.md` |
| Optional | PDF export | Only after M5 |

## 7. Who does what

### Ayush: Node API and verification

- M0 and M1: Express app, health route, stub analyze route, request validation, error format.
- M2: `piiMasker.js`, `quoteVerifier.js`, call to Python with a timeout.
- M3 and M4: contradiction quote checks, `replyDiffEngine.js`.
- Watch out: normalizing text shifts character positions, so keep a map back to the original. Test with emoji, double spaces and a phone number before the quote.

### Lokesh: AI service

- M0: FastAPI app, a health route, shared secret check.
- M2: `/internal/extract` with Pydantic models and one repair retry.
- M3: `/internal/contradictions`, including question ranking.
- M4: `/internal/reply-extract`.
- Watch out: treat pasted text as untrusted data, and never set verification fields in Python.

### Prakhar: Frontend

- M1: input panel and split-screen view, built from `analyze-response.json`.
- M2: highlighting from `start_idx` and `end_idx`, loading and error states.
- M3: contradiction alerts and questions panel.
- M4: reply drawer, accept or reject, change log in localStorage.
- Watch out: render all text as plain text, and never decide a status in the browser.

### Varad: Evaluation and export

- M1: `runner.py` running against the stub.
- M2 and M3: 15 hand-labelled golden cases, run against the real API.
- M5: publish measured results, collect user feedback.
- Watch out: Python counts emoji positions differently from JavaScript. Compare using UTF-16.

## 8. Working without blocking each other

| Person waiting | Waiting for | Use meanwhile |
| --- | --- | --- |
| Prakhar | Node API | `samples/analyze-response.json` |
| Ayush | AI service | `samples/internal-extract-response.json` |
| Varad | Real extraction | The stub route |
| Lokesh | Node | Call Python directly with masked sample text |

## 9. Setup details that often break

- **CORS:** Node must allow the deployed frontend’s address.
- **Environment variables:** list every name in `.env.example`, such as the LLM key, Python service URL and shared secret. Never commit real values.
- **Body size:** `reply-update` sends the whole brief, so its body limit must be well above 5,000 characters.
- **Timeouts:** agree one value for Node to Python. 15 seconds is a reasonable starting point.
- **Sleeping free hosting:** open both services before a demo.
- **Latency:** two LLM calls run in sequence. Measure early against the 6-second target.

## 10. Definition of done for any endpoint

- Response matches the schema.
- Bad input returns the right error code.
- A test covers the success path and at least one failure.
- No request text or personal data appears in logs.
- Reviewed by one teammate and merged into `develop`.

## 11. Decide as a team

- Which LLM provider and model?
- How do we keep the readiness total stable across runs of the same message?
- Do we accept the additions to the proposal: `value`, `note`, `edited_by_user` and `/internal/reply-extract`?
