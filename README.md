# BriefReady

**From Unclear Requests to Shared Project Understanding**

> An evidence-backed project clarity assistant that turns casual, incomplete chat or email project requests into a structured, editable draft brief—without inventing assumptions, requiring client logins, or needing external integrations.

| Field | Details |
| :--- | :--- |
| **Problem Statement** | BriefReady — Project Brief Review |
| **Team Name** | **Infinite Reboots** |
| **Institution** | Nutan Maharashtra Institute of Engineering and Technology (NMIET), Pune |
| **Team Members** | Lokesh Pravin Pawar (Group Leader), Ayush Nirmal, Varad Gaikwad, Prakhar Raj |
| **Current Stage** | Round 1: The Plan complete — Repository scaffolded for Round 2: The Build |

---

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [Problem Statement & Evidence](#2-problem-statement--evidence)
3. [Target Users & Organisational Setting](#3-target-users--organisational-setting)
4. [Proposed Solution & Core Differentiators](#4-proposed-solution--core-differentiators)
5. [End-to-End Workflow & Illustrative Example](#5-end-to-end-workflow--illustrative-example)
6. [Features & Scope Discipline](#6-features--scope-discipline)
7. [System Architecture & Technical Design](#7-system-architecture--technical-design)
8. [Repository Structure & Status](#8-repository-structure--status)
9. [Technology Stack & Justification](#9-technology-stack--justification)
10. [Security, Privacy, Accessibility & Responsible Design](#10-security-privacy-accessibility--responsible-design)
11. [Reliability & Evaluation Plan](#11-reliability--evaluation-plan)
12. [Development Plan, Risk Register & Expected Impact](#12-development-plan-risk-register--expected-impact)
13. [Team, Module Ownership & Individual Contributions](#13-team-module-ownership--individual-contributions)
14. [Judging Criteria Alignment](#14-judging-criteria-alignment)
15. [Disclosures, Submission Integrity & References](#15-disclosures-submission-integrity--references)
16. [Appendix A: 5-Question Field Survey Script](#16-appendix-a-5-question-field-survey-script)

---

## 1. Project Overview

Freelancers, student developers, and small software teams rarely receive formal specification documents. Real project requests usually arrive as short WhatsApp messages, direct messages, or casual emails that omit page counts, core features, content ownership, payment providers, deadlines, and the definition of done.

**BriefReady** lets a builder paste a single raw client message and immediately receive a structured, editable draft brief displayed side by side with the original wording:

- Every extracted requirement is labeled **`Confirmed`**, **`Unclear`**, or **`Missing`**.
- Every `Confirmed` and `Unclear` item cites a verbatim phrase from the original request.
- Deterministic backend code verifies every supporting quote before any item stays marked `Confirmed` (**"No Proof, No Confirm"**).
- Unresolved decisions are explicitly labeled **`To be confirmed`** rather than silently guessed or fabricated.
- Beyond the core brief, deliverables checklist, and copyable client questions, BriefReady introduces **three connected improvements**:
  1. **Contradiction Detector**
  2. **Risk-Ranked Questions**
  3. **Client Reply Loop**

No logins, client portals, or external integrations are required.

---

## 2. Problem Statement & Evidence

### The Core Problem

Consider a typical informal request:

> *"Build a modern website quickly."*

Or a more detailed real-world chat request:

> *"I need a modern e-commerce website with payment integration. Keep it simple as a one-page site, with a separate blog and customer login, and finish it ASAP."*

From that message alone, a builder cannot reliably determine:

- What visual style or reference layout counts as `"modern"` or `"simple"`.
- How the build can be a `"one-page site"` while also containing a `"separate blog"` and `"customer login"`.
- Which payment gateway is expected, and who sets up the merchant account.
- Who will provide product photos, descriptions, blog articles, and policy pages.
- What calendar date defines `"ASAP"`, and what criteria mark the project complete.

### Three Failure Points BriefReady Addresses

1. **Vague phrasing and missing decisions** inside informal chat or email requests that cause rework and misaligned expectations.
2. **Unverified AI-generated briefs** that turn assumptions into confident-sounding requirements.
3. **Scattered follow-up replies** that arrive separately and fail to update the agreed brief with a clear change trail.

### Why Existing Approaches Fall Short

- **Manual scoping checklists** require repetitive effort across fast-moving chat threads.
- **Client intake portals** collect cleaner inputs, but clients frequently hesitate to fill out an external form before receiving an initial reply.
- **General-purpose AI chatbots** parse raw text quickly, but rely on prompt wording alone to avoid guessing and rarely verify quotes deterministically or track field changes across follow-up replies.

### Supporting Industry & Published Research

| Source | Key Finding & Relevance |
| :--- | :--- |
| **PMI (2014)** | Survey of more than 2,000 practitioners reported that **47%** of unsuccessful projects failed to meet original goals primarily due to inaccurate requirements management, wasting an average of **5.1%** of every project dollar. |
| **ISO/IEC/IEEE 29148:2018 & Berry et al. (2003)** | Define well-formed requirements as unambiguous, complete, verifiable, and consistent, warning against unmeasurable words such as `"fast"` or `"user-friendly"` and identifying vague wording as a primary cause of misunderstanding. |
| **Chelli et al. (2024)** | Comparative study of 471 references across 11 systematic reviews found hallucination rates of **39.6%** for GPT-3.5 and **28.6%** for GPT-4. *(Concerns medical literature references rather than software requirements; cited by analogy to illustrate why BriefReady verifies every quoted phrase deterministically in backend code instead of relying solely on model confidence.)* |

### Primary Research: Round 1 Internal Pilot Survey

> **Transparency Note:** These three responses were collected from Team Infinite Reboots members as a quick Round 1 internal pilot and are **not** independent external validation. Broader outreach to external freelancers and NMIET student builders—including usefulness ratings and anonymized, permissioned quotes—is planned for Round 2 testing using the [Appendix A survey script](#16-appendix-a-5-question-field-survey-script).

| Survey / Interview Metric | Recorded Pilot Result (`n = 3` Internal Team Members) |
| :--- | :--- |
| **Incomplete chat/email requests received (Q1)** | `3 / 3` (100%) answered **Yes** |
| **Most frequently missing details (Q2)** | `3 / 3` Exact features (B), Content/images owner (C), Definition of done (G); `2 / 3` Deadline (D); `1 / 3` Page/screen count (A) |
| **Rework or extra work from unclear scope (Q3)** | `3 / 3` (100%) answered **Yes** |
| **Current clarification methods (Q4)** | Follow-up chat/call (`2 / 3`), Manual checklist (`1 / 3`), ChatGPT/AI (`1 / 3`) |

---

## 3. Target Users & Organisational Setting

| User | Role in BriefReady | Pain Point Addressed |
| :--- | :--- | :--- |
| **Solo Freelancers** | Pastes raw client requests, edits the draft brief, copies questions | Avoids estimating or starting builds based on guessed scope from short chats |
| **Small Teams & Student Builders** | Reviews settled asks vs. open blockers before assigning tasks | Establishes a single quote-backed baseline showing confirmed vs. pending items |
| **Clients** *(indirect recipient)* | Receives concise, prioritized questions sent manually by the builder | Resolves key decisions upfront in one reply instead of mid-project surprises |

**Organisational Setting:** A standalone browser tool requiring zero client logins, portals, or project-management integrations—designed for informal WhatsApp, email, and DM intake across freelancers, student teams, and small agencies.

---

## 4. Proposed Solution & Core Differentiators

### Core Trust Guardrail — "No Proof, No Confirm" Rule

> Any requirement labeled **`Confirmed`** whose quoted phrase cannot be matched in the normalized text (verified against the masked text and mapped back to the original) is **automatically downgraded by deterministic backend code** to **`Unclear (Unverified AI Inference)`** with a visible `downgrade_reason` before reaching the user's checklist.

### Three Named Improvements (Rounds 2 & 3 Differentiators)

1. **Contradiction Detector** — Flags conflicting instructions within the same request (or between an initial request and a later reply) rather than silently picking one side. The AI proposes a conflict, backend code verifies **both** supporting quotes exist verbatim, and the user confirms or dismisses the flag.
2. **Risk-Ranked Questions** — Orders clarification questions by how heavily each missing answer could affect *cost*, *timeline*, or *scope*, explains why each question matters, and displays a compact readiness count inside the questions view.
3. **Client Reply Loop** — Lets users paste a client's follow-up reply directly into BriefReady (zero integrations). The app extracts updates, proposes structured field diffs (e.g., `Deadline: To be confirmed → 20 February 2027`), preserves the original request unchanged, and logs an auditable change history awaiting user approval.

### Competitive Comparison

| Capability | General AI Chatbot | Client Intake Form | BriefReady (Proposed) |
| :--- | :--- | :--- | :--- |
| **Raw chat/email paste** | Yes | No (requires form adoption) | **Yes** (single paste, no onboarding) |
| **Quote verification** | Prompt-dependent | Direct form input | **Deterministic check + Auto-Downgrade** |
| **Contradiction detection** | Possible if asked; not verified by code | None on freeform text | **AI-proposed, dual-quote verified, user-confirmed** |
| **Prioritized questions** | Generic list | Static questionnaire | **Impact-ranked + readiness count** |
| **Reply loop & history** | Linear chat scroll | Separate resubmission | **Structured diffs + change log** |

---

## 5. End-to-End Workflow & Illustrative Example

### Workflow Sequence

```text
Paste Raw Request
  → Pre-LLM PII Masking
  → Isolated Structured AI Extraction
  → Deterministic Quote Verification & Auto-Downgrade
  → Contradiction & Risk-Ranking Pass
  → Split-Screen Review & Inline Editing
  → Copy Questions
  → Client Reply Loop
```

### Requirement Classification Rules

| Status | Meaning | System Verification Rule |
| :--- | :--- | :--- |
| **`Confirmed`** | Explicitly requested in the client's words | Verbatim `source_quote` matches a normalized span in the original text |
| **`Unclear`** | Vague/unmeasurable wording or failed quote check | Matched vague phrase, or AI `Confirmed` item auto-downgraded by code |
| **`Missing`** | Important project decision omitted from request | No quote required; displayed as **`To be confirmed`** in brief & checklist |

### Illustrative Before-and-After Walkthrough

**Input:** *"I need a modern e-commerce website with payment integration. Keep it simple as a one-page site, with a separate blog and customer login, and finish it ASAP."*

- **`Confirmed` (4):** E-commerce website (`"e-commerce website"`), Payment integration (`"payment integration"`), Blog (`"separate blog"`), Customer login (`"customer login"`).
- **`Unclear` (3):** Visual style (`"modern"`), Complexity scope (`"simple"`), Delivery timeline (`"ASAP"`).
- **`Missing` / `To be confirmed` (4):** Specific payment gateway choice *(payment integration is Confirmed, while the gateway choice itself is Missing)*; content/image owner; hosting, domain & admin dashboard; budget & definition of done.
- **Contradiction Flag *(user to confirm)*:** `"one-page site"` conflicts with `"separate blog"` (and likely multi-view `"customer login"`).
- **Risk-Ranked Questions *(Readiness: 4 of 11 key decisions confirmed; 4 high-impact blockers)*:**
  1. Single-page vs. multi-page architecture?
  2. Target date for `"ASAP"`?
  3. Preferred payment gateway and account owner?
  4. Budget range and definition of done?
- **Client Reply Loop Update:** Pasting *"Multi-page is fine, use Razorpay, launch by 20 February 2027, I will share product photos"* proposes **four structured field diffs** awaiting user acceptance while preserving the original request verbatim.

---

## 6. Features & Scope Discipline

### Essential Core Features (Round 2 Must-Build)

- Single-box raw request paste with locked side-by-side original wording viewer, live 5,000-character counter, and privacy warning.
- Pre-LLM regex PII masker replacing emails, phone numbers, and URLs with placeholders (`[EMAIL_1]`, `[PHONE_1]`, `[URL_1]`).
- Schema-validated extraction labeling `Confirmed`, `Unclear`, and `Missing` with verbatim quote span highlights.
- Vague-term flagging (`modern`, `simple`, `ASAP`, `clean`, `professional`, `quickly`) with clarification notes.
- Editable draft brief and deliverables checklist displaying `To be confirmed` for unresolved fields.
- One-click clipboard copy for brief, checklist, and client questions (plus optional ReportLab PDF export).

### Three Named Improvements (Rounds 2 & 3 Differentiators)

- **Contradiction Detector:** AI-proposed, dual-quote verified, user-confirmed conflict alerts.
- **Risk-Ranked Questions:** Impact-ordered client questions with rationale and compact readiness count.
- **Client Reply Loop:** Paste follow-up answers → proposed structured field diffs → auditable change history.

### Scope Boundaries

| Scope Tier | Items |
| :--- | :--- |
| **In Scope** | Single pasted request, PII masking, deterministic quote verification with auto-downgrade, split-screen highlighting, editable brief & checklist, clipboard copy, optional PDF export, and the three named improvements |
| **Future Scope** *(post-hackathon)* | Dedicated multilingual/Hinglish/Marathi tuning beyond initial test cases, requirement dependency warnings, what-if scope-change cards, optional read-only chat or email imports |
| **Out of Scope** | User accounts, live WhatsApp/Gmail/Slack bots, billing, legal contract generation, full project-management suites |

**Integrations & Data Sources:** Zero external integrations are required. The sole data source is the raw project request text pasted directly by the user; no external datasets are used.

---

## 7. System Architecture & Technical Design

### Core Architectural Principle

> **The Python AI service proposes; separate Node.js code verifies.**
>
> AI is used strictly for candidate extraction, ambiguity notes, conflict proposals, and question phrasing. PII masking, input limits, quote verification, auto-downgrade, and change-history logging are enforced by deterministic Node.js/JavaScript code.

### Architecture Flow

```mermaid
flowchart LR
    UI["React + Vite + Tailwind UI<br/>(5-Panel Split-Screen)"] -->|HTTPS JSON| API["Node.js + Express.js<br/>API Gateway"]
    subgraph NODE["Deterministic Layer (Node.js)"]
        API --> PII["Stage 1: piiMasker.js<br/>(Regex Masking)"]
        PII --> VER["Stage 3: quoteVerifier.js<br/>(Span Match & Auto-Downgrade)"]
        VER --> DIFF["replyDiffEngine.js<br/>(Field Diffs & Change Log)"]
    end
    subgraph PY["Internal AI Service (Python + FastAPI)"]
        EXT["Stage 2: ai_extractor.py<br/>(/internal/extract)"]
        AMB["ambiguity_contradiction.py<br/>(/internal/contradictions)"]
        PDF["pdf_export.py (Optional)<br/>(/internal/pdf)"]
    end
    PII -->|"Masked text + shared secret"| EXT
    EXT -->|"Pydantic v2 JSON"| AMB
    AMB -->|"Verified candidates"| VER
    API -.->|"Optional PDF export"| PDF
    EXT --> LLM["LLM API<br/>(Structured JSON Output)"]
```

### 4-Stage Deterministic Pipeline

1. **Stage 1 — Pre-LLM PII Masking (`server/src/services/piiMasker.js`)**: Node.js regex rules replace emails, phone numbers, and URLs with placeholders (`[EMAIL_1]`, `[PHONE_1]`, `[URL_1]`) before any external API call. The restoration map stays ephemeral in memory for that request only.
2. **Stage 2 — Schema-Enforced Extraction (`ai-service/app/ai_extractor.py`)**: Masked text is forwarded to the internal Python endpoint (`/internal/extract`) wrapped inside explicit `<client_request>` delimiter tags and treated strictly as untrusted data. Strict Pydantic v2 JSON Schema (`ai-service/app/schemas.py`) forces verbatim `source_quote` fields, with a 1-time schema-repair retry on malformed responses.
3. **Stage 3 — Deterministic Quote Verifier (`server/src/services/quoteVerifier.js`)**: Pure JavaScript normalizes case, collapses repeated whitespace, and unifies curly/straight quotes before searching `masked_text`. Verified character offsets (`start_idx`, `end_idx`) are mapped back to the original text for exact UI highlighting. If a `Confirmed` item has no verbatim match, backend code forces:
   - `status = "unclear"`
   - `verified_by_code = false`
   - `downgrade_reason = "Quote not found verbatim in original request."`
   
   The same verifier checks **both** quotes on every proposed contradiction.
4. **Stage 4 — Interactive Split-Screen UI (React + Vite + Tailwind CSS)**: Renders locked original wording on the left and structured cards on the right, highlighting exact spans on click, exposing inline edits, and driving the Client Reply Loop diff drawer.

### Public API Endpoint Contract (Node.js / Express.js)

| Endpoint | Method | Purpose & Key Payload Fields |
| :--- | :--- | :--- |
| `/api/analyze` | `POST` | Accepts `AnalyzeRequest` (`<= 5,000` chars); returns `AnalyzeResponse` (`items[]`, `contradictions[]`, `questions[]`, `readiness_confirmed`, `readiness_total`, `high_impact_blockers`). |
| `/api/reply-update` | `POST` | Accepts `ReplyUpdateRequest`; returns `ReplyUpdateResponse` (proposed diffs, new contradictions, updated readiness counts awaiting user approval). |
| `/api/export-pdf` | `POST` | Optional ReportLab endpoint accepting `{ items, contradictions, change_log }` and returning `application/pdf`. |
| `/api/health` | `GET` | Deployment health probe returning `{ "status": "ok", "model_configured": true, "version": "0.1.0" }`. |

**Standardized Error Codes (`ErrorResponse`):** `EMPTY_INPUT` (400), `INVALID_REQUEST` (400), `INPUT_TOO_LONG` (413), `RATE_LIMITED` (429), `AI_INVALID_OUTPUT` (502), `AI_UNAVAILABLE` (503), `AI_TIMEOUT` (504), `INTERNAL_ERROR` (500).

> **Internal Service Security:** Python FastAPI endpoints (`POST /internal/extract`, `POST /internal/contradictions`, `POST /internal/reply-extract`, `POST /internal/pdf`) are internal-only, unreachable from the browser, and require the `X-Internal-Secret` header from the Node.js gateway. All text sent to Python is already PII-masked.
>
> **Analyze Order:** mask → extract → verify quotes → contradictions & questions → verify contradiction quotes → respond. Full contract details live in [contracts/api-contract.md](file:///home/ayush/Development/BriefReady/contracts/api-contract.md).

### Core Data Schema Blueprint (Contract v1 / Pydantic v2)

Defined formally in [contracts/extraction.schema.json](file:///home/ayush/Development/BriefReady/contracts/extraction.schema.json) with example payloads in [contracts/samples/](file:///home/ayush/Development/BriefReady/contracts/samples):

- **`ProposedItem`** *(Python AI output)*: `category`, `label`, `status`, `value`, `source_quote`, `note`.
- **`ExtractedItem`** *(after Node.js verification)*: adds backend-owned `id`, `start_idx`, `end_idx` *(UTF-16 JS string indices, `end_idx` exclusive)*, `verified_by_code`, `downgrade_reason`, and `edited_by_user`.
  - `category`: `deliverable | feature | constraint | deadline | responsibility | content | other`
  - `status`: `confirmed | unclear | missing`
- **`ContradictionFlag`**: `quote_a`, `quote_b`, `verified_both_quotes`, and `user_decision` (`pending | confirmed | dismissed`). Unverified contradictions are **dropped by Node** and never reach the UI.

### Frontend 5-Panel Screen Specification

| Screen / Panel | Purpose & Key User Interactions |
| :--- | :--- |
| **1. Input & Privacy Banner** | Paste a single request (live 5,000-char counter), privacy warning against secrets/passwords, built-in sample requests for quick demos. |
| **2. Split-Screen Review Workspace** | Left: locked original wording with clickable highlight spans. Right: color + text badges (`Confirmed`, `Unclear`, `Missing`) and contradiction alerts. |
| **3. Editable Brief & Checklist** | Inline editing for all brief sections and deliverables; unresolved items visibly labeled **`To be confirmed`**. |
| **4. Risk-Ranked Questions Panel** | Compact readiness tally (e.g., *"4 of 11 key decisions confirmed"*), High/Medium/Low grouped questions with impact rationale, one-click copy. |
| **5. Client Reply Loop & History** | Paste follow-up reply, review proposed side-by-side field diffs, accept or reject each change individually, inspect preserved change log. |

---

## 8. Repository Structure & Status

Target repository layout for Round 2: The Build, including per-member `ai-context/` lane guides:

```text
briefready/
├── README.md
├── .gitignore
├── .env.example
├── docker-compose.yml          # Optional: runs all services locally
├── .github/
│   ├── pull_request_template.md
│   ├── CODEOWNERS
│   └── workflows/ci.yml
├── ai-context/                 # Per-member lane & AI-assistant guardrails
│   ├── ayush.md
│   ├── lokesh.md
│   ├── prakhar.md
│   └── varad.md
├── contracts/                  # SHARED v1 (populated; changes need all 4 approvals)
│   ├── api-contract.md         # Public & internal endpoint contracts + rules
│   ├── extraction.schema.json  # JSON Schema (ProposedItem, ExtractedItem, etc.)
│   └── samples/                # 6 sample request/response/error JSON payloads
├── frontend/                   # Owner: Prakhar (awaiting Round 2 code)
│   ├── src/
│   │   ├── components/         # SplitScreen, BriefEditor, QuestionsPanel, ReplyDrawer
│   │   ├── pages/
│   │   ├── hooks/
│   │   ├── services/           # API client (calls /api/* only)
│   │   └── utils/
│   ├── package.json
│   └── vite.config.js
├── server/                     # Owner: Ayush (awaiting Round 2 code)
│   ├── src/
│   │   ├── routes/api.js
│   │   ├── services/
│   │   │   ├── piiMasker.js
│   │   │   ├── quoteVerifier.js
│   │   │   └── replyDiffEngine.js
│   │   ├── middleware/         # Rate limit, size cap, error handler
│   │   └── config/
│   ├── tests/
│   └── package.json
├── ai-service/                 # Owner: Lokesh (pdf_export.py: Varad; awaiting Round 2 code)
│   ├── app/
│   │   ├── main.py
│   │   ├── ai_extractor.py
│   │   ├── ambiguity_contradiction.py
│   │   ├── schemas.py          # Pydantic v2 models
│   │   └── pdf_export.py       # Optional ReportLab export (Varad)
│   ├── tests/
│   └── requirements.txt
├── eval/                       # Owner: Varad (currently named evals/ locally)
│   ├── golden_dataset.json
│   ├── runner.py
│   └── results/
└── docs/                       # Populated Round 1/2 documentation
    ├── architecture.md
    ├── BriefReady API Architecture and Team Build Plan.md
    ├── decisions.md            # Decision log (why we chose X)
    ├── testing.md              # Golden set & user feedback template
    └── contributions.md        # Round 2 contributions & AI disclosures
```

> **Current Status:** Root configuration (`.gitignore`, `.env.example`, `docker-compose.yml`), `.github/` (`CODEOWNERS`, `pull_request_template.md`, `workflows/ci.yml`), `ai-context/`, `contracts/` (v1 + 6 sample JSON files), and `docs/` are all in place. Application directories (`frontend/`, `server/`, `ai-service/`) are ready for Round 2 implementation. The local evaluation directory is still named `evals/` and should be renamed to `eval/` to match `CODEOWNERS` and `ci.yml`.

### Team Workflow & Collaboration Rules

- **Branching:** Branch off `develop` — never push directly to `main` or `develop`.
  - `feature/frontend-<task>` (Prakhar)
  - `feature/server-<task>` (Ayush)
  - `feature/ai-<task>` (Lokesh)
  - `feature/eval-<task>` (Varad)
- **Commits:** Conventional format `type(scope): message` (e.g., `feat(server): add offset mapping`, `feat(ai): add repair retry`, `feat(frontend): add span highlighting`, `test(eval): add adversarial cases`).
- **Contract Changes:** Any change to `contracts/` requires a pull request and approval from **all four** team members.
- **Lane Boundaries & AI Context:** See [ai-context/](file:///home/ayush/Development/BriefReady/ai-context) (`ayush.md`, `lokesh.md`, `prakhar.md`, `varad.md`) for each member's editable lane, hard rules, and pre-PR checklists.
- **Secrets:** Never commit `.env` or API keys; use `.env.example`.

> **Environment Note:** [.env.example](file:///home/ayush/Development/BriefReady/.env.example) and [docker-compose.yml](file:///home/ayush/Development/BriefReady/docker-compose.yml) are ready; copy `.env.example` to `.env` before running locally.

### Running Both Services Locally

**Option 1 — Two terminals (fast dev loop, zero Docker needed)**

Generate a shared secret once (use the exact same value in both terminals):

```bash
export INTERNAL_API_SECRET="$(node -e "console.log(require('crypto').randomBytes(24).toString('hex'))")"
```

Terminal 1 — **Python AI Service (`ai-service/`)**:

```bash
cd ai-service
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt

# Use LLM_PROVIDER=fake for free offline testing matching contracts/samples/
# Or set LLM_PROVIDER=openrouter, LLM_MODEL=..., and LLM_API_KEY=... for a real LLM
INTERNAL_API_SECRET="$INTERNAL_API_SECRET" \
LLM_PROVIDER=fake \
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

Terminal 2 — **Node.js API Server (`server/`)**:

```bash
cd server
npm install

FRONTEND_ORIGIN=http://localhost:5173 \
AI_SERVICE_URL=http://127.0.0.1:8000 \
INTERNAL_API_SECRET="$INTERNAL_API_SECRET" \
TRUST_PROXY=false \
node server.js
```

Verify both services end-to-end by sending every file in `contracts/samples/*-request.json` and validating each response against `contracts/extraction.schema.json`:

```bash
# From repo root (defaults to http://localhost:3001)
node server/scripts/smoke-test-samples.js
# Or against a deployed URL:
API_BASE_URL=https://briefready-server.onrender.com node server/scripts/smoke-test-samples.js
```

**Option 2 — Docker Compose** *(requires Dockerfiles for all services in `docker-compose.yml`)*

```bash
cp .env.example .env
# Edit .env and set INTERNAL_API_SECRET (32+ chars for production) and LLM_API_KEY (or LLM_PROVIDER=fake)
docker compose up --build ai-service server
```

### Deploying to Render (Two Web Services)

Deploy the Python AI service **first**, then point the Node.js server at its `https://` URL.

#### 1. `briefready-ai-service` (Python / FastAPI)

| Render Setting | Value |
| :--- | :--- |
| **Root Directory** | `ai-service` |
| **Runtime** | Python 3 (or Docker using `ai-service/Dockerfile`) |
| **Build Command** | `pip install -r requirements.txt` |
| **Start Command** | `uvicorn app.main:app --host 0.0.0.0 --port $PORT` |
| **Health Check Path** | *(leave blank or note `/internal/health` requires `X-Internal-Secret`)* |

**Environment variables for `briefready-ai-service`:**

| Variable | Required | Value / Notes |
| :--- | :---: | :--- |
| `INTERNAL_API_SECRET` | Yes | Random string, **32+ characters** (must match the Node server). Startup fails if blank. |
| `LLM_PROVIDER` | No | `openrouter` (default) or `fake` (offline sample responses). |
| `LLM_MODEL` | Yes *(unless `fake`)* | Model ID supported by OpenRouter with strict JSON Schema output (e.g. `openai/gpt-4o-mini`). |
| `LLM_API_KEY` | Yes *(unless `fake`)* | OpenRouter API key. Never expose to frontend. |
| `LLM_TIMEOUT_SECONDS` | No | Default `12` (shorter than Node's 15s timeout). Note: 1 retry can reach `2 × timeout`. |
| `LLM_MAX_REPAIR_RETRIES` | No | Default `1`. |

#### 2. `briefready-server` (Node.js / Express)

| Render Setting | Value |
| :--- | :--- |
| **Root Directory** | *(repo root `.` so `server/Dockerfile` can copy `contracts/extraction.schema.json`)* |
| **Runtime** | Docker |
| **Dockerfile Path** | `server/Dockerfile` |
| **Health Check Path** | `/api/health` |

*(If using Render's native Node runtime instead of Docker, leave Root Directory at repo root, Build Command `npm --prefix server ci --omit=dev`, Start Command `node server/server.js`.)*

**Environment variables for `briefready-server`:**

| Variable | Required | Value / Notes |
| :--- | :---: | :--- |
| `NODE_ENV` | Yes | `production` (enforces `INTERNAL_API_SECRET` length `>= 32`). |
| `PORT` | Auto | Render injects `PORT` (defaults to `3001`). |
| `FRONTEND_ORIGIN` | Yes | Exact deployed frontend origin with **no trailing slash** (e.g. `https://briefready.vercel.app`). |
| `AI_SERVICE_URL` | Yes | Deployed `https://` URL of `briefready-ai-service` (e.g. `https://briefready-ai-service.onrender.com`). **Must use `https://`** so `X-Internal-Secret` is encrypted in transit. |
| `INTERNAL_API_SECRET` | Yes | **Exact same** 32+ character secret set on `briefready-ai-service`. |
| `TRUST_PROXY` | Yes | `1` on Render (verify `req.ip` is the caller's address, not Render's proxy). |
| `MAX_INPUT_CHARS` | No | Default `5000`. |
| `REQUEST_TIMEOUT_MS` | No | Default `15000`. |
| `RATE_LIMIT_WINDOW_MS` | No | Default `60000` (1 minute). |
| `RATE_LIMIT_MAX_REQUESTS` | No | Default `30` POST requests per IP per window. |
| `APP_VERSION` | No | Default `0.1.0` (returned by `GET /api/health`). |
| `LLM_API_KEY` | No | Optional on `server/`; used only to report `model_configured` on `GET /api/health`. |

#### 3. Post-Deploy Smoke Check

```bash
API_BASE_URL=https://briefready-server.onrender.com node server/scripts/smoke-test-samples.js
```

> **Free-tier tip:** Warm up both Render services before a live demo so cold starts do not trip Node's 15-second timeout.

---

## 9. Technology Stack & Justification

| Layer | Technology | Justification |
| :--- | :--- | :--- |
| **Frontend** | React + Vite + Tailwind CSS | Rapid component development for split-screen highlighting and inline editing |
| **Backend API Gateway** | Node.js + Express.js | Public REST endpoints, input limits (`<= 5,000` chars), rate limits, and deterministic verification separated from the AI service |
| **AI Service (Internal)** | Python + FastAPI + Pydantic v2 | Internal-only endpoints protected by a shared secret, with native Pydantic v2 schema validation |
| **AI Extraction** | LLM API (Structured JSON Output) | Parses messy natural language into strict schemas; abstracted to prevent vendor lock-in |
| **Deterministic Layer** | Pure JavaScript (Regex + substring matcher) | Reproducible PII masking, quote verification, offset mapping, and Auto-Downgrade Rule in Node.js |
| **Storage** | Browser `localStorage` + optional MongoDB | Privacy-friendly zero-login persistence by default; optional DB if needed later |
| **Export & Hosting** | Clipboard API, optional ReportLab, Vercel + Render | Zero-dependency copy for chats/emails; straightforward judge-accessible URLs |

---

## 10. Security, Privacy, Accessibility & Responsible Design

### Risk & Engineering Mitigation Matrix

| Challenge / Risk | Engineering Mitigation |
| :--- | :--- |
| **Hallucinated quotes / silent assumptions** | `quoteVerifier.js` checks normalized verbatim substrings; mismatches auto-downgrade `Confirmed → Unclear` with a visible reason. |
| **Indirect prompt injection** | Pasted text is wrapped inside `<client_request>` delimiter tags treated strictly as untrusted data, alongside strict schema validation and a 5,000-char cap. |
| **PII & sensitive data exposure** | Pre-paste warning banner + `piiMasker.js` regex replacement (`[EMAIL_1]`, `[PHONE_1]`, `[URL_1]`) prior to LLM API calls; restoration map held in memory for that request only. **Known limitation:** *only emails, phone numbers, and URLs are masked—client names and other personal details are not.* |
| **Internal service exposure** | Python endpoints accept only requests carrying a shared secret and are not reachable from the browser. |
| **API downtime / broken JSON** | Inline empty-input check, 1-time schema-repair retry, strict timeouts, graceful fallback notice, and a labeled offline synthetic demo toggle. |
| **Human oversight & data minimization** | No automatic client emailing; every item remains an editable draft; no permanent server storage by default; one-click **Clear / Delete Brief** button. |

### Accessibility

- Requirement status badges (`Confirmed`, `Unclear`, `Missing`) combine **both color and text labels** rather than relying on color alone.

### Failure-Mode & Graceful Degradation Matrix

| Failure Scenario | System Handling & User-Visible Behavior |
| :--- | :--- |
| **Empty or whitespace-only request** | Inline validation message before any API call (no tokens spent). |
| **Over-limit input (`> 5,000` chars)** | Live character counter warns user to trim input before submission. |
| **LLM returns invalid JSON** | Backend executes 1 automated schema-repair retry; otherwise surfaces a clean retry error. |
| **LLM timeout / quota exceeded** | Graceful fallback notice preserving pasted text, plus labeled offline synthetic demo option. |
| **Minimal request (e.g., *"hi call me"*)** | Marks brief predominantly `Missing` / `To be confirmed` with baseline discovery questions. |
| **Python AI service unavailable** | Node.js API returns a clear error notice and preserves the user's pasted text. |

---

## 11. Reliability & Evaluation Plan

### 15-Case Golden Test Dataset (`eval/golden_dataset.json` + `eval/runner.py`)

Three test cases per category across five categories:

| Category | Example Scenarios | Behaviour Verified |
| :--- | :--- | :--- |
| **1. Ultra-vague requests** | *"Build a modern website quickly"*; *"Need an app like Zomato ASAP"* | Buzzwords flagged `Unclear`; no invented pages, stack, or dates |
| **2. Contradictory requests** | `"one-page site"` + `"blog and login"`; `"no backend"` + `"user accounts"` | Conflicts flagged with both quotes verified verbatim, not resolved silently |
| **3. Messy chat & Hinglish** | WhatsApp abbreviations, run-on lines, Hindi-English phrasing | Requirements extracted without breaking exact quote span matches |
| **4. Well-specified briefs** | 200-word scopes with pages, gateway, owner, and deadline | Accurate `Confirmed` items with few false `Missing` warnings |
| **5. Adversarial & edge cases** | Empty string, prompt-injection text, synthetic phone/email | Injection ignored; PII masked before AI call; graceful empty-input error |

### Round 2 Evaluation Targets *(Targets, Not Measured Results)*

| Metric | Target | Verification Method |
| :--- | :--- | :--- |
| **Quote grounding on `Confirmed` items** | **100%** | `runner.py` re-checks spans against the original text independently |
| **Unverified confirmation leakage** | **0%** | Negative unit tests with altered mock quotes |
| **Valid structured JSON rate** | **>= 98%** *(with 1 repair retry)* | Batch run across all 15 golden test cases |
| **Contradiction detection recall** | **>= 80%** *(on planted conflicts)* | Human-labelled Category 2 test cases |
| **End-to-end latency** | **< 6 seconds average** *(both service hops)* | Logged response times from React request through Node.js and Python services |

---

## 12. Development Plan, Risk Register & Expected Impact

### Three-Round Development Plan

| Round | Objectives | Deliverables |
| :--- | :--- | :--- |
| **Round 1: The Plan** | Problem analysis, research, two-service architecture, three named improvements, and team split | Master Report, four individual role reports, survey script, and evaluation protocol |
| **Round 2: The Build** | Working end-to-end MVP inside the official build window | PII masking, AI extraction, quote verifier, split-screen UI, editable brief, Contradiction Detector v1, Risk-Ranked Questions, initial Client Reply Loop |
| **Round 3: The Finish** | Reliability, testing, refinement, and final documentation | 15-case Golden Test results, external user feedback & changes made, full change history, privacy/accessibility review, final presentation & roadmap |

### Expected Impact

Freelancers and student teams can reduce mid-build rework, catch conflicting instructions before quoting timelines, and send shorter, impact-ordered questions backed by the client's own words. *(These are expected benefits to be tested during Rounds 2 and 3, not proven results.)*

### Project Risk Register

| Risk | Likelihood | Impact | Mitigation |
| :--- | :--- | :--- | :--- |
| **Two-service integration & extra network hop** | Medium | Medium | Lock the shared JSON contract on Day 1, run health checks on both services, and measure latency with both hops included. |
| **Cross-stack ramp-up (role shifts across team)** | Medium | Medium | Lock shared API/schema contracts on Day 1 of the build window; share React starter notes early. |
| **LLM API rate limit or latency during live demo** | Medium | High | Provider-abstracted client, strict timeout + 1 retry, and labeled offline synthetic demo toggle. |
| **Free hosting tier sleeping before live demo** | Medium | Medium | Warm up both Render services (Node.js and Python) prior to judge demonstration. |
| **Over-scoping before core workflow stabilizes** | Medium | High | Deliver core review workflow and 3 named improvements first; treat PDF export as optional polish. |

---

## 13. Team, Module Ownership & Individual Contributions

| # | Team Member | Role | Planned Module Ownership |
| :---: | :--- | :--- | :--- |
| **1 (Leader)** | **Lokesh Pravin Pawar** | Group Leader & Core AI Pipeline Lead | `ai-service/app/main.py`, `ai_extractor.py`, `ambiguity_contradiction.py`, `schemas.py` |
| **2** | **Ayush Nirmal** | Backend, Verification Engine & Security Lead | `server/src/routes/api.js`, `piiMasker.js`, `quoteVerifier.js`, `replyDiffEngine.js`, `middleware/`, `config/` |
| **3** | **Varad Gaikwad** | Research, AI Evaluation & Export Lead | `eval/golden_dataset.json`, `eval/runner.py`, `eval/results/`, `ai-service/app/pdf_export.py` *(optional)* |
| **4** | **Prakhar Raj** | Frontend & UX Lead | `frontend/` (React + Vite + Tailwind 5-panel UI) |

### Contribution Details

- **Lokesh Pravin Pawar — Group Leader & Core AI Pipeline Lead**
  - *Round 1 Contribution:* Coordinated the four-member team, defined the shared API contract, locked the three named improvements, verified consistency across all four individual reports, and compiled the Master Report.
  - *Planned Build:* `<client_request>` prompt isolation, structured LLM extraction, Pydantic v2 JSON schemas & 1-time retry, vague-term taxonomy, AI-proposed Contradiction Detector prompts, Risk-Ranked Question scoring, and readiness tally logic.

- **Ayush Nirmal — Backend, Verification Engine & Security Lead**
  - *Round 1 Contribution:* Defined the Node.js & Express.js endpoint contracts, designed the pre-LLM regex PII masking strategy, formulated quote-normalization rules (whitespace, casing, curly quotes), and documented indirect prompt-injection and rate-limiting safeguards.
  - *Planned Build:* Express.js routes (`/api/analyze`, `/api/reply-update`, `/api/export-pdf`, `/api/health`) with size caps & rate limits, `piiMasker.js`, `quoteVerifier.js` with offset mapping, Auto-Downgrade Rule & dual-quote contradiction checks, and `replyDiffEngine.js`.

- **Varad Gaikwad — Research, AI Evaluation & Export Lead**
  - *Round 1 Contribution:* Designed the 5-category Golden Test Dataset blueprint and Round 2 target metrics, compiled the competitive comparison table and literature references, drafted the Appendix A field survey script, and planned the optional ReportLab PDF export pipeline.
  - *Planned Build:* 15-case Golden Test Dataset, automated evaluation runner (`runner.py`), external survey/interview synthesis and usability testing, and optional ReportLab PDF export (`pdf_export.py`).

- **Prakhar Raj — Frontend & UX Lead**
  - *Round 1 Contribution:* Specified the 5-panel Frontend Screen Specification, planned the split-screen character-span highlighting interaction flow, defined color-plus-text accessibility standards for status badges, and structured inline editing & the `To be confirmed` checklist experience.
  - *Planned Build:* React + Vite + Tailwind CSS application covering the paste-request panel & privacy notice, split-screen click-to-highlight viewer, inline editable brief/checklist, Risk-Ranked Questions panel, Client Reply Loop diff drawer, and one-click copy/clear controls.

---

## 14. Judging Criteria Alignment

Each round is judged independently out of **100 points**:

| Round 1: The Plan (100 pts) | Round 2: The Build (100 pts) | Round 3: The Finish (100 pts) |
| :--- | :--- | :--- |
| Understanding of the problem statement (**25**) | Core workflow runs end to end (**30**) | Completeness of the product (**25**) |
| The proposed solution (**25**) | Technical depth and reliability (**25**) | The three improvements delivered (**20**) |
| Technical plan (**20**) | Progress against the plan (**20**) | Reliability under normal use (**20**) |
| Originality of approach (**15**) | The three improvements you named (**15**) | Usability and real-world fit (**20**) |
| Feasibility and scope (**15**) | Usability so far (**10**) | Documentation and roadmap (**15**) |

---

## 15. Disclosures, Submission Integrity & References

### AI Assistance Disclosure

AI assistants (**ChatGPT, Claude, and Gemini**) were used during Round 1 for brainstorming, refining scope, and structuring the proposal, and **Claude** was used to draft the repo structure, Git workflow, `ai-context/` files, `contracts/`, and `docs/` templates (tracked in [docs/contributions.md](file:///home/ayush/Development/BriefReady/docs/contributions.md)). All four members of **Team Infinite Reboots** reviewed, verified, and own the final problem framing, architecture, module breakdown, and submission contents. Literature references were checked against their original sources by the team.

### Open-Source Libraries, Build Window & Data Responsibility

- Planned libraries and services (React, Vite, Tailwind CSS, Node.js, Express.js, FastAPI, Pydantic v2, LLM API with structured JSON output, optional ReportLab, optional MongoDB Atlas, Vercel, Render) will follow their respective licenses.
- Templates, boilerplate, prior code, external services, and significant AI-generated components will be clearly disclosed in accordance with the event's general rules and submission integrity guidelines.
- Product coding begins strictly inside the official build window.
- All demo and test data will be synthetic, public, or explicitly permissioned.

### References

1. Project Management Institute (PMI). (2014). *Pulse of the Profession® In-Depth Report: Requirements Management — A Core Competency for Project and Program Success.* PMI.
2. ISO/IEC/IEEE. (2018). *ISO/IEC/IEEE 29148:2018 — Systems and software engineering — Life cycle processes — Requirements engineering.*
3. Berry, D. M., Kamsties, E., & Krieger, M. M. (2003). *From Contract Drafting to Software Specification: Linguistic Sources of Ambiguity — A Handbook.* University of Waterloo.
4. Chelli, M., Descamps, J., Lavoué, V., Trojani, C., Azar, M., Deckert, M., Raynier, J.-L., Clowez, G., Boileau, P., & Ruetsch-Chelli, C. (2024). Hallucination Rates and Reference Accuracy of ChatGPT and Bard for Systematic Reviews: Comparative Analysis. *Journal of Medical Internet Research*, 26, e53164.

---

## 16. Appendix A: 5-Question Field Survey Script

Used to collect external problem-validation evidence during Round 2 testing:

1. Have you ever received an incomplete project request over chat or email? *(Yes / No)*
2. Which details were most often missing? *(Page/screen count, features, content owner, payment/API choice, deadline, budget, definition of done, other)*
3. Have you ever done extra or reworked tasks because a requirement was unclear or assumed? *(Yes / No — optional 1-line example)*
4. How do you currently clarify vague client requests? *(Call, WhatsApp, form/doc, manual checklist, AI chatbot, other)*
5. How useful would a free web tool be that highlights vague phrases, flags contradictions, and drafts prioritized questions with exact client quotes? *(1–5 scale, plus optional permissioned quote)*

---

*Built by **Team Infinite Reboots** — Nutan Maharashtra Institute of Engineering and Technology (NMIET), Pune.*
