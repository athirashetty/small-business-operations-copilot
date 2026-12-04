"""Pydantic schemas for order management."""
from __future__ import annotations

from typing import Literal, Optional
from pydantic import BaseModel, Field

from .request import ExtractedItem

OrderStatus = Literal[
    "request_submitted",
    "awaiting_owner_confirmation",
    "confirmed",
    "preparing",
    "ready",
    "dispatched",
    "completed",
    "cancelled",
    "rejected",
]


class OrderEdit(BaseModel):
    items: list[ExtractedItem] = Field(min_length=1, max_length=100)
    discount_rupees: float = Field(default=0, ge=0, le=1_000_000)
    tax_rupees: float = Field(default=0, ge=0, le=1_000_000)
    notes: Optional[str] = Field(default=None, max_length=1000)


class RejectInput(BaseModel):
    reason: str = Field(min_length=1, max_length=500)


class ClarifyInput(BaseModel):
    question: str = Field(min_length=1, max_length=500)


class StatusInput(BaseModel):
    status: Literal["preparing", "ready", "dispatched", "completed", "cancelled"]
