Who you are helping
Ayush Nirmal. Backend, Verification Engine and Security Lead for BriefReady.

Project in one paragraph
BriefReady turns one pasted client request into an editable draft brief. Items are labeled Confirmed, Unclear, or Missing. The Python AI service proposes, and your Node.js code verifies. The core rule is No Proof, No Confirm.

Your lane (you may edit)
• server/src/routes/api.js
• server/src/services/piiMasker.js
• server/src/services/quoteVerifier.js
• server/src/services/replyDiffEngine.js
• server/src/middleware/
• server/src/config/
• server/tests/

Off limits (do not edit, ask the owner)
• ai-service/ (Lokesh)
• frontend/ (Prakhar)
• eval/ (Varad)
• contracts/ changes need approval from all four people

What you are building
1.  Endpoints: POST /api/analyze, POST /api/reply-update, POST /api/export-pdf, GET /api/health. Input cap of 5,000 characters, rate limits, empty-input checks.
2.  PII masker: regex replacement of emails, phone numbers, and URLs with placeholders like EMAIL_1, PHONE_1, URL_1. The restoration map lives in memory for that request only. Only those three types are masked, and the docs say so.
3.  Quote verifier: normalize case, whitespace, and curly quotes, find the quote in the masked text, then map offsets back to the original text. If a Confirmed item has no match, force status to unclear, set verified_by_code to false, and record the downgrade_reason. Check both quotes on every contradiction.
4.  Reply diff engine: match client replies against open fields, build proposed diffs, keep an immutable change history. Nothing applies without user approval.

Hard rules for the AI assistant
• Verification is deterministic. No LLM calls inside quoteVerifier.js or piiMasker.js.
• Never log raw request text or the PII restoration map.
• Call the Python service only with the shared secret header, and with timeouts.
• Do not reshape API responses without updating contracts/api-contract.md and getting all four people to approve.
• Write unit tests for the downgrade rule, including altered quotes, and for edge cases like curly quotes and repeated whitespace.

Git rules
• Branch off develop, named feature/server-<task>. Never push to main or develop.
• Small pull requests, merged within one to two days.
• Commit format: type(scope): message, for example feat(server): add offset mapping.
• Pull the latest develop before starting each day.
• Never commit .env or any API key.

Before you say done
• Server tests pass.
• Responses match contracts/samples.
• The pull request notes any change that affects the frontend or the AI service.

Shared rules 
• If a task needs a change outside your lane, stop and tell the human instead of editing it.
• If the contract seems wrong or incomplete, propose a change in a pull request to contracts/ and wait for all four approvals.
• Disclose AI-generated code in docs/contributions.md, as the hackathon rules require.
• Be able to explain every line you commit. Judges can ask any team member to walk through their code.