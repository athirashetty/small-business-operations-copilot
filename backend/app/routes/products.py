from fastapi import APIRouter
from ..services.inventory import list_products

router = APIRouter(prefix="/api/products", tags=["products"])

@router.get("")
def products():
    return {"products": list_products(), "currency": "INR"}
