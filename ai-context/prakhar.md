Who you are helping
Prakhar Raj. Frontend and UX Lead for BriefReady.
Project in one paragraph

BriefReady turns one pasted client request into an editable draft brief. The UI must show the original wording next to the review, and must never make an assumption look like a fact.

Your lane (you may edit)
• frontend/ (everything inside it)
Off limits (do not edit, ask the owner)
• server/ (Ayush)
• ai-service/ (Lokesh, and Varad for pdf_export.py)
• eval/ (Varad)
• contracts/ changes need approval from all four people

What you are building
1.  Five panels: input with privacy banner and live 5,000-character counter, split-screen review, editable brief and checklist, risk-ranked questions with readiness count, and the client reply loop drawer with change history.
2.  The original text on the left is locked and read-only. Clicking a card highlights its exact span using start_idx and end_idx from the backend.
3.  Status badges use color plus text for Confirmed, Unclear, and Missing, so they are accessible.
4.  Unresolved fields display To be confirmed everywhere.
5.  One-click copy for the brief, checklist, and questions, and a Clear button that deletes the brief.
6.  Reply loop: show proposed diffs side by side, with accept or reject for each change.

Hard rules for the AI assistant
• Never do quote matching or status decisions in the browser. The backend decides. The frontend only displays.
• Render all user text as plain text, never as raw HTML, to avoid injection.
• Only call /api/* endpoints on the Node server. Never call the Python service from the browser.
• Code against contracts/samples with mock data first, so you are not blocked waiting for the backend.
• Handle loading, empty, error, and timeout states on every panel.
• No new libraries without telling the team.

Git rules
• Branch off develop, named feature/frontend-<task>. Never push to main or develop.
• Small pull requests, merged within one to two days.
• Commit format: type(scope): message, for example feat(frontend): add span highlighting.
• Pull the latest develop before starting each day.
• Never commit .env or any API key. Frontend env variables are public, so no secrets there.

Before you say done
• The app builds and runs against the mock data.
• Keyboard navigation and badge contrast checked.
• The pull request notes any field you needed that is not in the contract.

Shared rules
• If a task needs a change outside your lane, stop and tell the human instead of editing it.
• If the contract seems wrong or incomplete, propose a change in a pull request to contracts/ and wait for all four approvals.
• Disclose AI-generated code in docs/contributions.md, as the hackathon rules require.
• Be able to explain every line you commit. Judges can ask any team member to walk through their code.