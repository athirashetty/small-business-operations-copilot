"""Pydantic schemas for products and inventory operations."""
from __future__ import annotations

from typing import Optional
from pydantic import BaseModel, Field


class ProductCreate(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    sku: Optional[str] = Field(default=None, max_length=64)
    category: str = Field(default="General", min_length=1, max_length=80)
    unit: str = Field(default="piece", min_length=1, max_length=32)
    selling_price: float = Field(ge=0, le=1_000_000)
    cost_price: Optional[float] = Field(default=None, ge=0, le=1_000_000)
    stock: float = Field(default=0, ge=0, le=1_000_000)
    low_stock_threshold: float = Field(default=5, ge=0, le=100_000)
    image_url: Optional[str] = Field(default=None, max_length=500)
    aliases: list[str] = Field(default_factory=list, max_length=30)


class ProductUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=160)
    sku: Optional[str] = Field(default=None, max_length=64)
    category: Optional[str] = Field(default=None, min_length=1, max_length=80)
    unit: Optional[str] = Field(default=None, min_length=1, max_length=32)
    selling_price: Optional[float] = Field(default=None, ge=0, le=1_000_000)
    cost_price: Optional[float] = Field(default=None, ge=0, le=1_000_000)
    low_stock_threshold: Optional[float] = Field(default=None, ge=0, le=100_000)
    image_url: Optional[str] = Field(default=None, max_length=500)
    aliases: Optional[list[str]] = Field(default=None, max_length=30)
    active: Optional[bool] = None


class StockAdjustmentInput(BaseModel):
    delta: float = Field(ne=0, ge=-100_000, le=100_000)
    reason: str = Field(default="manual_adjustment", min_length=2, max_length=80)
    notes: Optional[str] = Field(default=None, max_length=300)
