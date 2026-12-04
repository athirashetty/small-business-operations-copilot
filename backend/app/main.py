"""Dukaan Saathi FastAPI application entry point."""
from __future__ import annotations

import sys
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

REPO_ROOT = Path(__file__).resolve().parents[2]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from .config import get_settings
from .database import init_db
from .routes import (
    ai,
    auth,
    bills,
    customers,
    notifications,
    orders,
    products,
    quotations,
    reports,
    requests,
    suppliers,
    udhaar,
    whatsapp,
)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    yield


settings = get_settings()

app = FastAPI(
    title="Dukaan Saathi API",
    version="2.0.0",
    description="AI-powered small-business operations copilot connecting shop owners and customers.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(products.router)
app.include_router(customers.router)
app.include_router(requests.router)
app.include_router(orders.router)
app.include_router(quotations.router)
app.include_router(bills.router)
app.include_router(udhaar.router)
app.include_router(suppliers.router)
app.include_router(notifications.router)
app.include_router(whatsapp.router)
app.include_router(reports.router)
app.include_router(ai.router)


@app.get("/health")
def health():
    return {"status": "ok", "version": "2.0.0"}
