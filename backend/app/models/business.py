"""Pydantic schemas for customers, quotations, invoices, udhaar, suppliers, POs, and WhatsApp."""
from __future__ import annotations

from datetime import datetime
from typing import Literal, Optional
from pydantic import BaseModel, Field


class CustomerCreate(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    phone: Optional[str] = Field(default=None, max_length=30)
    email: Optional[str] = Field(default=None, max_length=180)
    address: Optional[str] = Field(default=None, max_length=300)
    notes: Optional[str] = Field(default=None, max_length=1000)
    whatsapp_opt_in: bool = True


class CustomerUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    phone: Optional[str] = Field(default=None, max_length=30)
    email: Optional[str] = Field(default=None, max_length=180)
    address: Optional[str] = Field(default=None, max_length=300)
    notes: Optional[str] = Field(default=None, max_length=1000)
    whatsapp_opt_in: Optional[bool] = None


class QuotationLineInput(BaseModel):
    product_id: Optional[int] = None
    product_name: str = Field(min_length=1, max_length=160)
    quantity: float = Field(gt=0, le=100_000)
    unit: str = Field(min_length=1, max_length=32)
    unit_price: Optional[float] = Field(default=None, ge=0, le=1_000_000)


class QuotationCreate(BaseModel):
    customer_id: Optional[int] = None
    order_id: Optional[int] = None
    items: list[QuotationLineInput] = Field(min_length=1, max_length=100)
    tax_rate_percent: float = Field(default=0, ge=0, le=100)
    discount_rupees: float = Field(default=0, ge=0, le=1_000_000)
    notes: Optional[str] = Field(default=None, max_length=1000)
    valid_days: int = Field(default=7, ge=1, le=365)


class CreditOrPaymentCreate(BaseModel):
    customer_id: int
    amount: float = Field(gt=0, le=10_000_000)
    description: str = Field(min_length=2, max_length=300)
    payment_method: Literal["cash", "upi", "bank", "udhaar", "other"] = "cash"
    invoice_id: Optional[int] = None
    order_id: Optional[int] = None
    due_date: Optional[datetime] = None


class DisputeInput(BaseModel):
    reason: str = Field(min_length=3, max_length=400)


class SupplierCreate(BaseModel):
    name: str = Field(min_length=2, max_length=160)
    phone: Optional[str] = Field(default=None, max_length=30)
    email: Optional[str] = Field(default=None, max_length=180)
    address: Optional[str] = Field(default=None, max_length=300)
    notes: Optional[str] = Field(default=None, max_length=1000)


class SupplierUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=160)
    phone: Optional[str] = Field(default=None, max_length=30)
    email: Optional[str] = Field(default=None, max_length=180)
    address: Optional[str] = Field(default=None, max_length=300)
    notes: Optional[str] = Field(default=None, max_length=1000)
    active: Optional[bool] = None


class SupplierProductLinkInput(BaseModel):
    product_id: int
    purchase_price: float = Field(ge=0, le=1_000_000)
    lead_time_days: int = Field(default=2, ge=0, le=180)


class PurchaseOrderItemInput(BaseModel):
    product_id: Optional[int] = None
    product_name: str = Field(min_length=1, max_length=160)
    quantity_ordered: float = Field(gt=0, le=100_000)
    unit: str = Field(min_length=1, max_length=32)
    unit_price: float = Field(ge=0, le=1_000_000)


class PurchaseOrderCreate(BaseModel):
    supplier_id: int
    items: list[PurchaseOrderItemInput] = Field(min_length=1, max_length=100)
    notes: Optional[str] = Field(default=None, max_length=1000)


class PurchaseOrderStatusInput(BaseModel):
    status: Literal["pending_approval", "approved", "sent", "cancelled"]


class PurchaseOrderReceiveLine(BaseModel):
    item_id: int
    quantity_received: float = Field(gt=0, le=100_000)


class PurchaseOrderReceiveInput(BaseModel):
    items: list[PurchaseOrderReceiveLine] = Field(min_length=1, max_length=100)


class WhatsAppPrepareInput(BaseModel):
    phone: Optional[str] = None
    customer_id: Optional[int] = None
    message: str = Field(min_length=1, max_length=2000)
