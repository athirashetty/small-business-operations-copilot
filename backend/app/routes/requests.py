import json
from fastapi import APIRouter, HTTPException
from ..database import connect
from ..models.request import RequestCreate
from ..services.quotation import build
from ..services.audit import record

router = APIRouter(prefix="/api/requests", tags=["requests"])

@router.post("")
def create_request(payload: RequestCreate):
    extracted = payload.model_dump()
    items = [i.model_dump() for i in payload.items] if payload.items else []
    lines, warnings, total = build(items)
    if not payload.items:
        warnings.append("No structured items were provided. Connect the request extractor or add items before approval.")
    if payload.missing_details:
        warnings.extend(f"Clarification needed: {detail}" for detail in payload.missing_details)
    if any(i["confidence"] < .65 for i in items):
        warnings.append("One or more extracted items have low confidence and need review.")
    clarification = payload.needs_clarification or bool(payload.missing_details) or not items or any(
        line["stock_status"] in ("unmatched", "unit_mismatch") for line in lines)
    status = "needs_clarification" if clarification else "pending_approval"
    with connect() as db:
        cur = db.execute("INSERT INTO requests(customer_name,original_message,language,extraction_json) VALUES(?,?,?,?)",
                         (payload.customer_name, payload.original_message, payload.language, json.dumps(extracted, ensure_ascii=False)))
        request_id = cur.lastrowid
        cur = db.execute("INSERT INTO orders(request_id,status,items_json,warnings_json,total_paise) VALUES(?,?,?,?,?)",
                         (request_id, status, json.dumps(lines), json.dumps(warnings), total))
        order_id = cur.lastrowid
    record(order_id, "request_received", {"request_id": request_id, "original_message": payload.original_message})
    record(order_id, "quotation_created", {"item_count": len(lines), "total_paise": total, "status": status})
    from .orders import get_order
    return get_order(order_id)
