# BriefReady architecture

BriefReady turns one pasted client request into an editable draft brief. **Python proposes, Node verifies.**

Status: planned design. Update this file as the build changes.

## Components

```mermaid
flowchart LR
  B["Browser: React + Vite + Tailwind<br/>(localStorage)"] -->|"/api/*"| N["Node.js + Express<br/>mask, verify, diff"]
  N -->|"/internal/* + shared secret<br/>masked text only"| P["Python FastAPI<br/>Pydantic v2"]
  P --> L["LLM API"]
```

## Analyze flow

1. Node rejects empty or over-limit input (5,000 characters).
2. Node masks emails, phone numbers and URLs.
3. Python asks the LLM for structured items.
4. Node verifies each quote and downgrades unmatched confirmed items to unclear.
5. Python proposes contradictions and questions.
6. Node verifies both quotes of each contradiction and responds.

## Reply loop

The client's reply produces proposed diffs. Nothing changes until the user accepts. History stays in the browser.

## Trust boundaries

| Boundary | Risk | Control |
|---|---|---|
| Pasted text to LLM | Prompt injection | Delimiter tags, schema validation, quote verification |
| Server to LLM provider | Personal data exposure | Regex masking before the call |
| Browser to Python | Direct access to AI service | Shared secret, no browser calls |

Known limitation: client names and other personal details are not masked.

## External services and libraries

| Item | Use | Version / model |
|---|---|---|
| React, Vite, Tailwind CSS | Frontend | TBD |
| Node.js, Express | Public API | TBD |
| FastAPI, Pydantic v2 | AI service | TBD |
| LLM API | Extraction, conflicts, questions | TBD |
| Vercel, Render | Hosting | n/a |
| ReportLab (optional) | PDF export | TBD |
| MongoDB (optional) | Storage, only if needed | TBD |

Datasets: a 15-case synthetic golden set (`eval/golden_dataset.json`). No external datasets planned.

API shapes: see `../contracts/`.
