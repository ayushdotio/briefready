# Decision log

Add a new entry when you choose between real alternatives. Don't rewrite old entries; add a new one that replaces it.
Status: Proposed, Accepted, or Replaced.

| # | Decision | Why | Cost we accept | Status |
|---|---|---|---|---|
| 1 | Separate Node verifier and Python AI service | The code that checks is independent of the code that proposes | Two deployments, extra network hop | Accepted (Round 1) |
| 2 | Quote checks are deterministic code, no LLM | Repeatable and testable | Proves the words exist, not that the label follows from them | Accepted (Round 1) |
| 3 | Zero-login, browser storage | Less personal data held, less to build | Brief doesn't follow the user across devices | Accepted (Round 1) |
| 4 | Monorepo, feature branches into `develop` | One place for the contract and reviews | Needs small, frequent merges | Proposed |
| 5 | Add `value`, `note`, `edited_by_user` to items | Reply diffs, explanations, honest edit labels | Contract differs from the proposal | Proposed |
| 6 | Add `/internal/reply-extract` | Nothing else reads the client reply | One more endpoint and LLM call | Proposed |

## Open questions

- How do we keep `readiness_total` stable across runs of the same message?
- Where does Node validate against the schema: input from Python, output to frontend, or both?
- Which LLM provider and model?

## Template

**Decision:**
**Options considered:**
**Why this one:**
**What could go wrong:**
**Decided by / date:**
