"""Pydantic schemas for authentication and user/shop profiles."""
from __future__ import annotations

from typing import Literal, Optional
from pydantic import BaseModel, Field, field_validator, model_validator


class OwnerRegisterRequest(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    shop_name: str = Field(min_length=2, max_length=160)
    email: Optional[str] = Field(default=None, max_length=180)
    phone: Optional[str] = Field(default=None, max_length=30)
    password: str = Field(min_length=6, max_length=128)
    address: Optional[str] = Field(default=None, max_length=300)
    category: str = Field(default="General Store", min_length=2, max_length=80)
    preferred_language: str = Field(default="en", min_length=2, max_length=16)

    @model_validator(mode="after")
    def require_email_or_phone(self) -> "OwnerRegisterRequest":
        if not (self.email and self.email.strip()) and not (self.phone and self.phone.strip()):
            raise ValueError("Provide at least an email address or phone number.")
        return self


class CustomerRegisterRequest(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    shop_code: str = Field(min_length=3, max_length=24)
    email: Optional[str] = Field(default=None, max_length=180)
    phone: Optional[str] = Field(default=None, max_length=30)
    password: str = Field(min_length=6, max_length=128)
    address: Optional[str] = Field(default=None, max_length=300)
    preferred_language: str = Field(default="en", min_length=2, max_length=16)

    @model_validator(mode="after")
    def require_email_or_phone(self) -> "CustomerRegisterRequest":
        if not (self.email and self.email.strip()) and not (self.phone and self.phone.strip()):
            raise ValueError("Provide at least an email address or phone number.")
        return self


class LoginRequest(BaseModel):
    identifier: str = Field(min_length=2, max_length=180)
    password: str = Field(min_length=1, max_length=128)
    expected_role: Optional[Literal["owner", "customer"]] = None

    @field_validator("identifier")
    @classmethod
    def clean_identifier(cls, value: str) -> str:
        stripped = value.strip()
        if not stripped:
            raise ValueError("Email or phone is required.")
        return stripped


class RefreshRequest(BaseModel):
    refresh_token: str = Field(min_length=10)


class ForgotPasswordRequest(BaseModel):
    identifier: str = Field(min_length=2, max_length=180)


class ResetPasswordRequest(BaseModel):
    token: str = Field(min_length=8)
    new_password: str = Field(min_length=6, max_length=128)


class ProfileUpdateRequest(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    phone: Optional[str] = Field(default=None, max_length=30)
    address: Optional[str] = Field(default=None, max_length=300)
    preferred_language: Optional[str] = Field(default=None, min_length=2, max_length=16)
    whatsapp_opt_in: Optional[bool] = None


class ShopUpdateRequest(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=160)
    address: Optional[str] = Field(default=None, max_length=300)
    category: Optional[str] = Field(default=None, min_length=2, max_length=80)
    phone: Optional[str] = Field(default=None, max_length=30)
    negative_stock_allowed: Optional[bool] = None
    whatsapp_opt_in: Optional[bool] = None
