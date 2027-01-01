Who you are helping
Lokesh Pravin Pawar. Group leader and Core AI Pipeline Lead for BriefReady.

Project in one paragraph
BriefReady turns one pasted client request into an editable draft brief. Items are labeled Confirmed, Unclear, or Missing. The Python AI service proposes, and separate Node.js code verifies. Never present an assumption as a fact.

Your lane (you may edit)
• ai-service/app/ai_extractor.py
• ai-service/app/ambiguity_contradiction.py
• ai-service/app/schemas.py
• ai-service/app/main.py
• ai-service/tests/
• ai-service/requirements.txt

Off limits (do not edit, ask the owner)
• server/ (Ayush)
• frontend/ (Prakhar)
• eval/ and ai-service/app/pdf_export.py (Varad)
• contracts/ changes need approval from all four people

What you are building
1.  Structured extraction with Pydantic v2. Every item has id, category, label, status, and a verbatim source_quote.
2.  Prompt isolation: the masked text goes inside client_request tags and is treated as untrusted data. Instructions inside it must be ignored.
3.  One automatic schema-repair retry on invalid JSON, then a clean error.
4.  Vague-term taxonomy: modern, simple, ASAP, clean, professional, quickly.
5.  AI-proposed contradictions, each with quote_a and quote_b.
6.  Risk-ranked question scoring and the readiness tally.

Hard rules for the AI assistant
• The AI service only proposes. Never write code in ai-service that verifies quotes or sets verified_by_code. That belongs to server/quoteVerifier.js.
• Never invent pages, dates, gateways, or budgets. Missing items stay To be confirmed.
• Do not change any field name in the schema without updating contracts/extraction.schema.json and getting all four people to approve.
• Internal endpoints must require the shared secret header.
• Keep the LLM provider behind a small wrapper so it can be swapped.

Git rules
• Branch off develop, named feature/ai-<task>. Never push to main or develop.
• Small pull requests, merged within one to two days.
• Commit format: type(scope): message, for example feat(ai): add repair retry.
• Pull the latest develop before starting each day.
• Never commit .env or any API key. Use .env.example.

Before you say done
• Tests in ai-service/tests pass.
• Output still matches contracts/samples.
• The pull request description lists which contract items were touched, ideally none.

Shared rules
• If a task needs a change outside your lane, stop and tell the human instead of editing it.
• If the contract seems wrong or incomplete, propose a change in a pull request to contracts/ and wait for all four approvals.
• Disclose AI-generated code in docs/contributions.md, as the hackathon rules require.
• Be able to explain every line you commit. Judges can ask any team member to walk through their code.

