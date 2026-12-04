"""Authentication, registration, password reset, and profile endpoints."""
from __future__ import annotations

import secrets
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from ..db.orm_models import CustomerProfile, Shop, User
from ..db.session import get_db
from ..models.auth import (
    CustomerRegisterRequest,
    ForgotPasswordRequest,
    LoginRequest,
    OwnerRegisterRequest,
    ProfileUpdateRequest,
    RefreshRequest,
    ResetPasswordRequest,
    ShopUpdateRequest,
)
from ..services.auth import (
    AuthContext,
    decode_token,
    find_user_by_identifier,
    generate_shop_code,
    get_current_user,
    hash_password,
    hash_token,
    issue_token_pair,
    require_owner,
    verify_password,
)
from ..services.rate_limit import check_rate_limit

router = APIRouter(prefix="/api/auth", tags=["auth"])


def _serialize_auth_response(user: User, shop: Shop, customer: CustomerProfile | None, access: str, refresh: str) -> dict:
    return {
        "access_token": access,
        "refresh_token": refresh,
        "token_type": "bearer",
        "user": {
            "id": user.id,
            "name": user.name,
            "email": user.email,
            "phone": user.phone,
            "role": user.role,
            "preferred_language": user.preferred_language,
        },
        "shop": {
            "id": shop.id,
            "name": shop.name,
            "shop_code": shop.shop_code,
            "address": shop.address,
            "category": shop.category,
            "phone": shop.phone,
            "negative_stock_allowed": shop.negative_stock_allowed,
            "whatsapp_opt_in": shop.whatsapp_opt_in,
        },
        "customer_profile": (
            {
                "id": customer.id,
                "name": customer.name,
                "phone": customer.phone,
                "email": customer.email,
                "address": customer.address,
                "whatsapp_opt_in": customer.whatsapp_opt_in,
            }
            if customer is not None
            else None
        ),
    }


def _check_duplicate_user(db: Session, email: str | None, phone: str | None) -> None:
    clean_email = email.strip().lower() if email and email.strip() else None
    clean_phone = phone.strip() if phone and phone.strip() else None
    conditions = []
    if clean_email:
        conditions.append(User.email == clean_email)
    if clean_phone:
        conditions.append(User.phone == clean_phone)
    if not conditions:
        return
    existing = db.scalar(select(User).where(or_(*conditions)))
    if existing:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="An account with this email or phone already exists.")


@router.post("/register/owner", status_code=status.HTTP_201_CREATED)
def register_owner(payload: OwnerRegisterRequest, request: Request, db: Session = Depends(get_db)):
    check_rate_limit(request, "register_owner", max_requests=20, window_seconds=60)
    clean_email = payload.email.strip().lower() if payload.email and payload.email.strip() else None
    clean_phone = payload.phone.strip() if payload.phone and payload.phone.strip() else None
    _check_duplicate_user(db, clean_email, clean_phone)

    user = User(
        name=payload.name.strip(),
        email=clean_email,
        phone=clean_phone,
        password_hash=hash_password(payload.password),
        role="owner",
        preferred_language=payload.preferred_language,
    )
    db.add(user)
    db.flush()

    shop = Shop(
        owner_id=user.id,
        name=payload.shop_name.strip(),
        shop_code=generate_shop_code(db),
        address=payload.address.strip() if payload.address else None,
        category=payload.category.strip(),
        phone=clean_phone,
    )
    db.add(shop)
    db.commit()
    db.refresh(user)
    db.refresh(shop)

    access, refresh = issue_token_pair(user)
    return _serialize_auth_response(user, shop, None, access, refresh)


@router.post("/register/customer", status_code=status.HTTP_201_CREATED)
def register_customer(payload: CustomerRegisterRequest, request: Request, db: Session = Depends(get_db)):
    check_rate_limit(request, "register_customer", max_requests=20, window_seconds=60)
    code = payload.shop_code.strip().upper()
    shop = db.scalar(select(Shop).where(Shop.shop_code == code))
    if shop is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Invalid shop code. Ask your shopkeeper for their Dukaan Saathi shop code.")

    clean_email = payload.email.strip().lower() if payload.email and payload.email.strip() else None
    clean_phone = payload.phone.strip() if payload.phone and payload.phone.strip() else None
    _check_duplicate_user(db, clean_email, clean_phone)

    user = User(
        name=payload.name.strip(),
        email=clean_email,
        phone=clean_phone,
        password_hash=hash_password(payload.password),
        role="customer",
        preferred_language=payload.preferred_language,
    )
    db.add(user)
    db.flush()

    # Link to an existing offline customer profile in this shop if phone matches and is unlinked.
    existing_profile = None
    if clean_phone:
        existing_profile = db.scalar(
            select(CustomerProfile).where(
                CustomerProfile.shop_id == shop.id,
                CustomerProfile.phone == clean_phone,
                CustomerProfile.user_id.is_(None),
            )
        )
    if existing_profile is not None:
        existing_profile.user_id = user.id
        existing_profile.name = payload.name.strip()
        if clean_email:
            existing_profile.email = clean_email
        if payload.address:
            existing_profile.address = payload.address.strip()
        profile = existing_profile
    else:
        profile = CustomerProfile(
            shop_id=shop.id,
            user_id=user.id,
            name=payload.name.strip(),
            phone=clean_phone,
            email=clean_email,
            address=payload.address.strip() if payload.address else None,
        )
        db.add(profile)

    db.commit()
    db.refresh(user)
    db.refresh(profile)

    access, refresh = issue_token_pair(user)
    return _serialize_auth_response(user, shop, profile, access, refresh)


@router.post("/login")
def login(payload: LoginRequest, request: Request, db: Session = Depends(get_db)):
    check_rate_limit(request, "login", max_requests=30, window_seconds=60)
    user = find_user_by_identifier(db, payload.identifier)
    if user is None or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid credentials.")
    if not user.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account is disabled.")
    if payload.expected_role and user.role != payload.expected_role:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"This account belongs to the {user.role} portal. Please sign in through the {user.role} login page.",
        )

    if user.role == "owner":
        shop = db.scalar(select(Shop).where(Shop.owner_id == user.id))
        if shop is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Shop workspace not found.")
        profile = None
    else:
        profile = db.scalar(select(CustomerProfile).where(CustomerProfile.user_id == user.id))
        if profile is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Customer profile not found.")
        shop = db.get(Shop, profile.shop_id)
        if shop is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Associated shop not found.")

    access, refresh = issue_token_pair(user)
    return _serialize_auth_response(user, shop, profile, access, refresh)


@router.post("/refresh")
def refresh_tokens(payload: RefreshRequest, db: Session = Depends(get_db)):
    decoded = decode_token(payload.refresh_token, expected_type="refresh")
    user_id = int(decoded["sub"])
    user = db.get(User, user_id)
    if user is None or not user.is_active:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Account unavailable.")
    access, refresh = issue_token_pair(user)
    return {"access_token": access, "refresh_token": refresh, "token_type": "bearer"}


@router.post("/forgot-password")
def forgot_password(payload: ForgotPasswordRequest, request: Request, db: Session = Depends(get_db)):
    check_rate_limit(request, "forgot_password", max_requests=15, window_seconds=60)
    user = find_user_by_identifier(db, payload.identifier)
    if user is None:
        # Never leak whether an account exists.
        return {
            "message": "If an account matches that email or phone, password reset instructions have been prepared.",
            "delivery_channel": "not_configured",
        }
    raw_token = secrets.token_urlsafe(24)
    user.reset_token_hash = hash_token(raw_token)
    user.reset_token_expires_at = datetime.now(timezone.utc) + timedelta(minutes=15)
    db.commit()
    return {
        "message": "Password reset token generated (15 min validity). Email/SMS gateway is not configured in local mode; use the reset token below to complete reset.",
        "delivery_channel": "local_preview",
        "reset_token": raw_token,
    }


@router.post("/reset-password")
def reset_password(payload: ResetPasswordRequest, request: Request, db: Session = Depends(get_db)):
    check_rate_limit(request, "reset_password", max_requests=15, window_seconds=60)
    token_digest = hash_token(payload.token.strip())
    user = db.scalar(select(User).where(User.reset_token_hash == token_digest))
    if user is None or user.reset_token_expires_at is None:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid or expired reset token.")
    expires_at = user.reset_token_expires_at
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    if expires_at < datetime.now(timezone.utc):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Reset token has expired.")

    user.password_hash = hash_password(payload.new_password)
    user.reset_token_hash = None
    user.reset_token_expires_at = None
    db.commit()
    return {"message": "Password updated successfully. You may now sign in."}


@router.get("/me")
def get_me(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if user.role == "owner":
        shop = db.scalar(select(Shop).where(Shop.owner_id == user.id))
        profile = None
    else:
        profile = db.scalar(select(CustomerProfile).where(CustomerProfile.user_id == user.id))
        shop = db.get(Shop, profile.shop_id) if profile else None
    if shop is None:
        raise HTTPException(status_code=404, detail="Associated shop not found.")
    return {
        "user": {
            "id": user.id,
            "name": user.name,
            "email": user.email,
            "phone": user.phone,
            "role": user.role,
            "preferred_language": user.preferred_language,
        },
        "shop": {
            "id": shop.id,
            "name": shop.name,
            "shop_code": shop.shop_code,
            "address": shop.address,
            "category": shop.category,
            "phone": shop.phone,
            "negative_stock_allowed": shop.negative_stock_allowed,
            "whatsapp_opt_in": shop.whatsapp_opt_in,
        },
        "customer_profile": (
            {
                "id": profile.id,
                "name": profile.name,
                "phone": profile.phone,
                "email": profile.email,
                "address": profile.address,
                "whatsapp_opt_in": profile.whatsapp_opt_in,
            }
            if profile
            else None
        ),
    }


@router.patch("/me")
def update_me(payload: ProfileUpdateRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if payload.name is not None:
        user.name = payload.name.strip()
    if payload.phone is not None:
        clean_phone = payload.phone.strip() or None
        if clean_phone and clean_phone != user.phone:
            clash = db.scalar(select(User).where(User.phone == clean_phone, User.id != user.id))
            if clash:
                raise HTTPException(status_code=409, detail="Phone number already in use.")
        user.phone = clean_phone
    if payload.preferred_language is not None:
        user.preferred_language = payload.preferred_language.strip().lower()

    if user.role == "customer":
        profile = db.scalar(select(CustomerProfile).where(CustomerProfile.user_id == user.id))
        if profile:
            if payload.name is not None:
                profile.name = user.name
            if payload.phone is not None:
                profile.phone = user.phone
            if payload.address is not None:
                profile.address = payload.address.strip() or None
            if payload.whatsapp_opt_in is not None:
                profile.whatsapp_opt_in = payload.whatsapp_opt_in
    db.commit()
    return get_me(user, db)


@router.patch("/shop")
def update_shop(payload: ShopUpdateRequest, ctx: AuthContext = Depends(require_owner), db: Session = Depends(get_db)):
    shop = db.get(Shop, ctx.shop.id)
    assert shop is not None
    if payload.name is not None:
        shop.name = payload.name.strip()
    if payload.address is not None:
        shop.address = payload.address.strip() or None
    if payload.category is not None:
        shop.category = payload.category.strip()
    if payload.phone is not None:
        shop.phone = payload.phone.strip() or None
    if payload.negative_stock_allowed is not None:
        shop.negative_stock_allowed = payload.negative_stock_allowed
    if payload.whatsapp_opt_in is not None:
        shop.whatsapp_opt_in = payload.whatsapp_opt_in
    db.commit()
    db.refresh(shop)
    return {
        "id": shop.id,
        "name": shop.name,
        "shop_code": shop.shop_code,
        "address": shop.address,
        "category": shop.category,
        "phone": shop.phone,
        "negative_stock_allowed": shop.negative_stock_allowed,
        "whatsapp_opt_in": shop.whatsapp_opt_in,
    }


@router.post("/logout")
def logout():
    return {"message": "Signed out."}
