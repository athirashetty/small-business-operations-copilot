from typing import Literal
from pydantic import BaseModel, Field, field_validator

class ExtractedItem(BaseModel):
    product_name: str = Field(min_length=1, max_length=120)
    quantity: float = Field(gt=0, le=100000)
    unit: str = Field(min_length=1, max_length=30)
    confidence: float = Field(default=1, ge=0, le=1)

class RequestCreate(BaseModel):
    customer_name: str | None = Field(default=None, max_length=120)
    original_message: str = Field(min_length=1, max_length=4000)
    language: str = Field(default="en", min_length=2, max_length=16)
    # Integration seam for Anagha's extractor; absent items are never guessed.
    items: list[ExtractedItem] | None = Field(default=None, max_length=100)
    missing_details: list[str] = Field(default_factory=list, max_length=50)
    needs_clarification: bool = False

    @field_validator("original_message")
    @classmethod
    def nonblank_message(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Request message cannot be blank")
        return value.strip()
