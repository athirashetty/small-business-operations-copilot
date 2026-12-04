"""WhatsApp communication preparation endpoints."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..db.orm_models import CustomerProfile, Shop
from ..db.session import get_db
from ..models.business import WhatsAppPrepareInput
from ..services.auth import get_current_user
from ..services.whatsapp_service import build_whatsapp_link, is_whatsapp_api_configured

router = APIRouter(prefix="/api/whatsapp", tags=["whatsapp"])


@router.get("/status")
def whatsapp_status(user=Depends(get_current_user)):
    return {
        "business_api_configured": is_whatsapp_api_configured(),
        "click_to_chat_supported": True,
        "message": (
            "WhatsApp Business Cloud API configured."
            if is_whatsapp_api_configured()
            else "WhatsApp Business Cloud API credentials are not configured. Using verified wa.me click-to-chat drafts."
        ),
    }


@router.post("/prepare")
def prepare_whatsapp_message(
    payload: WhatsAppPrepareInput,
    user=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    phone = payload.phone
    if user.role == "owner":
        shop = db.scalar(select(Shop).where(Shop.owner_id == user.id))
        if shop is None:
            raise HTTPException(status_code=404, detail="Shop not found.")
        if payload.customer_id is not None:
            cust = db.scalar(
                select(CustomerProfile).where(
                    CustomerProfile.id == payload.customer_id,
                    CustomerProfile.shop_id == shop.id,
                )
            )
            if cust is None:
                raise HTTPException(status_code=404, detail="Customer not found.")
            if not cust.whatsapp_opt_in:
                raise HTTPException(
                    status_code=403,
                    detail=f"{cust.name} has opted out of WhatsApp communications.",
                )
            phone = phone or cust.phone
    else:
        profile = db.scalar(select(CustomerProfile).where(CustomerProfile.user_id == user.id))
        if profile is None:
            raise HTTPException(status_code=404, detail="Customer profile not found.")
        shop = db.get(Shop, profile.shop_id)
        if shop is None:
            raise HTTPException(status_code=404, detail="Shop not found.")
        phone = phone or shop.phone

    return build_whatsapp_link(phone, payload.message.strip())
