"""AI, Voice Transcription, Forecasting, and Assistant API routes."""
from __future__ import annotations

from typing import Any, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from ai.business_health import compute_business_health
from ai.customer_assistant import answer_customer_query
from ai.demand_forecasting import generate_7day_forecast
from ai.extract_request import extract_order_request
from ai.gemini_client import is_gemini_configured
from ai.inventory_assistant import analyze_inventory
from ai.multilingual import list_language_capabilities
from ai.sales_insights import answer_business_question, build_sales_insights
from ai.supplier_recommendations import recommend_supplier_orders
from ai.voice_assistant import confirm_voice_command, prepare_voice_command
from backend.app.db.orm_models import CustomerProfile, Shop
from backend.app.db.session import get_db
from backend.app.services.auth import AuthContext, get_current_user, require_customer, require_owner
from input.transcription import AudioValidationError, MockTranscriptionBackend, TranscriptionError, VoiceTranscriber

router = APIRouter(prefix="/api/ai", tags=["ai"])


class ExtractRequestInput(BaseModel):
    message: str = Field(min_length=1, max_length=4000)
    language: str = Field(default="en", min_length=2, max_length=16)


class ChatInput(BaseModel):
    question: str = Field(min_length=1, max_length=2000)
    language: str = Field(default="en", min_length=2, max_length=16)


class VoiceCommandInput(BaseModel):
    command: str = Field(min_length=1, max_length=2000)
    language: Optional[str] = Field(default=None, max_length=16)


class VoiceCommandConfirmInput(BaseModel):
    intent: str
    customer_id: Optional[int] = None
    product_id: Optional[int] = None
    quantity: Optional[float] = None
    amount_rupees: Optional[float] = None
    notes: Optional[str] = None


@router.get("/status")
def ai_status():
    return {
        "gemini_configured": is_gemini_configured(),
        "fallback_mode": "deterministic_local",
        "languages": list_language_capabilities(),
    }


@router.post("/extract-request")
def api_extract_request(
    payload: ExtractRequestInput,
    user=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if user.role == "owner":
        shop = db.scalar(select(Shop).where(Shop.owner_id == user.id))
    else:
        profile = db.scalar(select(CustomerProfile).where(CustomerProfile.user_id == user.id))
        shop = db.get(Shop, profile.shop_id) if profile else None
    if shop is None:
        raise HTTPException(status_code=404, detail="Shop not found.")
    result = extract_order_request(
        db=db,
        shop_id=shop.id,
        message=payload.message,
        language=payload.language,
        user_id=user.id,
        role=user.role,
    )
    db.commit()
    return result


@router.post("/transcribe")
async def api_transcribe_audio(
    file: UploadFile = File(...),
    language: str = Form(default="en"),
    user=Depends(get_current_user),
):
    """Server-side audio transcription bridge using input/transcription.py."""
    raw_bytes = await file.read()
    filename = file.filename or "recording.webm"
    ext = "." + filename.rsplit(".", 1)[-1].lower() if "." in filename else ".webm"
    transcriber = VoiceTranscriber(backend=MockTranscriptionBackend())
    try:
        res = transcriber.transcribe(raw_bytes, language=language, audio_format=ext)
    except (AudioValidationError, TranscriptionError, ValueError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    return {
        **res.to_dict(),
        "notice": (
            "Browser Web Speech API is recommended for live microphone dictation. "
            "Server-side STT currently uses the pluggable mock transcription backend unless an external STT provider is configured."
        ),
    }


@router.post("/chat")
def api_owner_chat(
    payload: ChatInput,
    ctx: AuthContext = Depends(require_owner),
    db: Session = Depends(get_db),
):
    return answer_business_question(
        db=db,
        shop=ctx.shop,
        user_id=ctx.user.id,
        question=payload.question,
        language=payload.language,
    )


@router.post("/customer-chat")
def api_customer_chat(
    payload: ChatInput,
    ctx: AuthContext = Depends(require_customer),
    db: Session = Depends(get_db),
):
    assert ctx.customer_profile is not None
    return answer_customer_query(
        db=db,
        shop=ctx.shop,
        customer=ctx.customer_profile,
        user_id=ctx.user.id,
        question=payload.question,
        language=payload.language,
    )


@router.post("/voice-command")
def api_voice_command(
    payload: VoiceCommandInput,
    ctx: AuthContext = Depends(require_owner),
    db: Session = Depends(get_db),
):
    return prepare_voice_command(
        db=db,
        shop=ctx.shop,
        user_id=ctx.user.id,
        command_text=payload.command,
        language=payload.language,
    )


@router.post("/voice-command/confirm")
def api_voice_command_confirm(
    payload: VoiceCommandConfirmInput,
    ctx: AuthContext = Depends(require_owner),
    db: Session = Depends(get_db),
):
    return confirm_voice_command(
        db=db,
        shop=ctx.shop,
        user_id=ctx.user.id,
        payload=payload.model_dump(),
    )


@router.get("/forecast")
def api_demand_forecast(
    ctx: AuthContext = Depends(require_owner),
    db: Session = Depends(get_db),
):
    return generate_7day_forecast(db, ctx.shop.id)


@router.get("/insights")
def api_owner_insights(
    ctx: AuthContext = Depends(require_owner),
    db: Session = Depends(get_db),
):
    sales = build_sales_insights(db, ctx.shop)
    inventory = analyze_inventory(db, ctx.shop.id)
    supplier_recs = recommend_supplier_orders(db, ctx.shop.id)
    return {
        "sales": sales,
        "inventory": inventory,
        "supplier_recommendations": supplier_recs["recommendations"],
    }


@router.get("/business-health")
def api_business_health(
    ctx: AuthContext = Depends(require_owner),
    db: Session = Depends(get_db),
):
    return compute_business_health(db, ctx.shop)
