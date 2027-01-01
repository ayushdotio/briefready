"""Shapes from contracts/extraction.schema.json. Do not rename fields."""
from typing import Literal

from pydantic import BaseModel, ConfigDict, model_validator

Category = Literal["deliverable", "feature", "constraint", "deadline",
                   "responsibility", "content", "other"]
Status = Literal["confirmed", "unclear", "missing"]


class ProposedItem(BaseModel):
    model_config = ConfigDict(extra="forbid")

    category: Category
    label: str
    status: Status
    value: str | None
    source_quote: str | None
    note: str | None

    @model_validator(mode="after")
    def missing_has_no_evidence(self):
        if self.status == "missing":
            self.value = None
            self.source_quote = None
        elif self.status == "confirmed" and not (self.value and self.source_quote):
            raise ValueError("confirmed items need both value and source_quote")
        return self


class ExtractRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    masked_text: str


class ProposedContradiction(BaseModel):
    model_config = ConfigDict(extra="forbid")

    quote_a: str
    source_a: Literal["original", "reply"]
    quote_b: str
    source_b: Literal["original", "reply"]
    explanation: str


class ProposedQuestion(BaseModel):
    model_config = ConfigDict(extra="forbid")

    text: str
    impact: Literal["high", "medium", "low"]
    rationale: str
    item_ids: list[str]
    contradiction_index: int | None


class ExtractResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")
    items: list[ProposedItem]

class ExtractedItem(BaseModel):
    model_config = ConfigDict(extra="allow")

    id: str


class ContradictionRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    masked_text: str
    items: list[ExtractedItem]
    masked_reply: str | None = None


class ContradictionResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    contradictions: list[ProposedContradiction]
    questions: list[ProposedQuestion]