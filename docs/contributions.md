# Team contributions

Each member fills in their own section, with PR or commit links. Record only work actually done.

## Lokesh Pravin Pawar (Group Leader, Core AI Pipeline)

Planned: extraction, schemas, contradiction detector, question ranking.

Done:

## Ayush Nirmal (Backend, Verification Engine, Security)

Planned: API routes, PII masker, quote verifier, reply diff engine.

Done:
- Express API gateway (`server/src/app.js`, `server/server.js`, `server/src/routes/api.js`) with `GET /api/health`, `POST /api/analyze`, `POST /api/reply-update` *(optional `POST /api/export-pdf` deferred to last)*.
- Ajv 2020-12 contract validation (`server/src/config/validator.js`), exact-match CORS limited to `FRONTEND_ORIGIN`, `200kb` JSON limit, unified `ErrorResponse` handler, `X-Content-Type-Options: nosniff`, `trust proxy`, `express-rate-limit` on POST routes, and startup `validateRequiredEnv()` (including `INTERNAL_API_SECRET` >= 32 chars when `NODE_ENV=production`).
- Deterministic `piiMasker.js` (URLs, emails, Indian & international phones, collision safety, immutable `restore()`), `quoteVerifier.js` (char-by-char UTF-16 normalization map, word boundaries, placeholder expansion, auto-downgrade, number-grounding guard, reusable `verifyContradictionsAndQuestions` with dedup), `aiClient.js` (`X-Internal-Secret`, `AbortSignal.timeout(15000)`), and `replyDiffEngine.js` (number-grounding guard on `new_value`, `current_brief` bounds: max 50 items / 20 contradictions / 1000-char strings).
- Automated `node:test` suites in `server/tests/` (zero raw request/PII logging audited).
- Dependencies added in `server/`: `ajv`, `ajv-formats`, `express-rate-limit`.

## Varad Gaikwad (Research, AI Evaluation, Export)

Planned: golden dataset, runner, user research, PDF export.

Done:
- Created a 15-case golden dataset with three cases each across ultra-vague, contradictory, messy-chat/Hinglish, well-specified, and adversarial categories.
- Created `eval/runner.py` to call the public API and evaluate JSON validity, schema validity, quote grounding, contradiction recall, and latency.
- Implemented independent source-quote verification against the original input, including UTF-16 offset checking.
- Committed and pushed the evaluation files in commit `153ed1f` on branch `feature/eval-golden-dataset`.
- Successfully checked Python syntax.

Pending:
- End-to-end execution against the real API across all 15 cases.
- Saving dated evaluation results in `eval/results/`.
- Documenting internal team pilot survey evidence (n = 3) and any external responses separately.
- Optional PDF export using ReportLab.

| ChatGPT | Assistance with evaluation dataset planning, Python runner drafting and debugging | Review pending |

## Prakhar Raj (Frontend and UX)

Planned: React app, split-screen review, editing, reply drawer, accessibility.

Done:

## AI assistance and reused material

| Tool | Used for | Reviewed by |
|---|---|---|
| ChatGPT, Claude, Gemini | Round 1 brainstorming and proposal structure | All four |
| Claude | Drafts of repo structure, Git workflow, AI context files, contracts, docs templates | |
| Antigravity (Gemini) | Round 2 `server/` implementation, tests, hardening, and `contracts/` `ProposedQuestion` update | Ayush Nirmal |

Templates or code written before the build window:

