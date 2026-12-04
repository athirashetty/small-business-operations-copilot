from typing import Literal
from pydantic import BaseModel, Field
from .request import ExtractedItem

OrderStatus = Literal['draft','needs_clarification','pending_approval','approved','rejected','completed']

class OrderEdit(BaseModel):
    items: list[ExtractedItem] = Field(min_length=1, max_length=100)

class RejectInput(BaseModel):
    reason: str = Field(min_length=1, max_length=500)

class StatusInput(BaseModel):
    status: Literal['completed']

class OrderOut(BaseModel):
    id: int
    request_id: int
    customer_name: str | None
    original_message: str
    language: str
    items: list[dict]
    warnings: list[str]
    total_paise: int
    total: float
    status: OrderStatus
    owner_decision: str | None
    created_at: str
    updated_at: str
    audit: list[dict] = []
