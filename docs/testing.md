# Testing and feedback

Only measured results go here.

## Golden set results

| Metric | Target | Measured | Date / commit |
|---|---|---|---|
| Quote grounding on confirmed items | 100% | | |
| Unverified confirmation leakage | 0% | | |
| Valid structured JSON (1 retry) | at least 98% | | |
| Contradiction recall | at least 80% | | |
| Average end-to-end latency | under 6 s | | |

## User feedback

Get permission before quoting anyone. Keep internal team responses separate from external ones.

| Date | Tester type | Task tried | What went wrong | Change made (PR) |
|---|---|---|---|---|

## Known limitations

- Only emails, phone numbers and URLs are masked before calling the LLM; client names, addresses, account details, passwords, and API keys pasted by users are **not** masked. *(Action for Frontend / Prakhar: show a clear warning before pasting not to include passwords or keys, and remind users to review every confirmed item.)*
- Deterministic quote verification is substring-based and does not understand negation (for example, `"need a blog"` still matches inside `"I do not need a blog"`). Users must review each confirmed item alongside the original wording.
