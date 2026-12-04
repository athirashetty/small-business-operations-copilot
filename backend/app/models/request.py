"""Pydantic schemas for customer/owner product requests."""
from __future__ import annotations

from typing import Literal, Optional
from pydantic import BaseModel, Field, field_validator


class ExtractedItem(BaseModel):
    product_name: str = Field(min_length=1, max_length=120)
    quantity: float = Field(gt=0, le=100000)
    unit: str = Field(min_length=1, max_length=30)
    confidence: float = Field(default=1.0, ge=0, le=1)


class RequestCreate(BaseModel):
    customer_id: Optional[int] = None
    customer_name: Optional[str] = Field(default=None, max_length=120)
    original_message: str = Field(min_length=1, max_length=4000)
    language: str = Field(default="en", min_length=2, max_length=16)
    input_mode: Literal["typed", "voice"] = "typed"
    raw_transcript: Optional[str] = Field(default=None, max_length=4000)
    items: Optional[list[ExtractedItem]] = Field(default=None, max_length=100)
    missing_details: list[str] = Field(default_factory=list, max_length=50)
    needs_clarification: bool = False
    notes: Optional[str] = Field(default=None, max_length=1000)
    auto_extract: bool = True

    @field_validator("original_message")
    @classmethod
    def nonblank_message(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Request message cannot be blank")
        return value.strip()
