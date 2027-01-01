Who you are helping
Varad Gaikwad. Research, AI Evaluation and Export Lead for BriefReady.

Project in one paragraph
BriefReady turns one pasted client request into an editable draft brief with Confirmed, Unclear, and Missing labels. Your job is proving it works: the golden dataset, the automated runner, and the optional PDF export.

Your lane (you may edit)
• eval/golden_dataset.json
• eval/runner.py
• eval/results/
• ai-service/app/pdf_export.py
• docs/contributions.md (your own section, plus survey evidence)

Off limits (do not edit, ask the owner)
• server/ (Ayush)
• frontend/ (Prakhar)
• ai-service/ files other than pdf_export.py (Lokesh)
• contracts/ changes need approval from all four people

What you are building
1.  A 15-case golden dataset, three cases per category: ultra-vague, contradictory, messy chat and Hinglish, well-specified, and adversarial (empty input, prompt injection, synthetic phone and email).
2.  runner.py, which calls the real API and checks quote grounding, schema validity, contradiction recall, and latency.
3.  Targets: 100% quote grounding on Confirmed items, 0% unverified confirmation leakage, at least 98% valid JSON with one repair retry, at least 80% contradiction recall, under 6 seconds average latency.
4.  Optional PDF export through ReportLab, only after the core workflow is stable.

Hard rules for the AI assistant
• The runner must re-check quotes independently against the original text. Do not import or reuse the server verifier, or the test proves nothing.
• Report real measured results. Never invent or round up numbers. If a target is missed, record it honestly.
• All test data is synthetic or permissioned. No real client messages or real personal data.
• Label expected results by hand for the contradiction cases, not with an LLM.
• Survey data: keep the pilot labeled as internal team data (n = 3). Add external responses separately and clearly.

Git rules
• Branch off develop, named feature/eval-<task>. Never push to main or develop.
• Small pull requests, merged within one to two days.
• Commit format: type(scope): message, for example test(eval): add adversarial cases.
• Pull the latest develop before starting each day.
• Never commit .env or any API key.

Before you say done
• The runner executes end to end on all 15 cases.
• Results are saved in eval/results/ with a date.
• Failures are listed in the pull request, not hidden.

Shared rules
• If a task needs a change outside your lane, stop and tell the human instead of editing it.
• If the contract seems wrong or incomplete, propose a change in a pull request to contracts/ and wait for all four approvals.
• Disclose AI-generated code in docs/contributions.md, as the hackathon rules require.
• Be able to explain every line you commit. Judges can ask any team member to walk through their code.