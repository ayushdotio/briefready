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


class ExtractResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")
    items: list[ProposedItem]
