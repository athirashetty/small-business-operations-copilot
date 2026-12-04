from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from .database import init_db
from .routes import products, requests, orders

@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    yield

app = FastAPI(title="Dukaan Saathi API", version="1.0.0", description="Inventory-backed quotations with owner-controlled approval.", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=["http://localhost:5173"], allow_credentials=True, allow_methods=["*"], allow_headers=["*"])
app.include_router(products.router)
app.include_router(requests.router)
app.include_router(orders.router)

@app.get("/health")
def health():
    return {"status": "ok"}
