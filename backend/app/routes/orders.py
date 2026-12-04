import json
from fastapi import APIRouter, HTTPException
from ..database import connect
from ..models.order import OrderEdit, RejectInput, StatusInput
from ..services.quotation import build
from ..services.audit import record, history

router = APIRouter(prefix="/api/orders", tags=["orders"])
VALID = {"draft", "needs_clarification", "pending_approval", "approved", "rejected", "completed"}

def get_order(order_id: int) -> dict:
    with connect() as db:
        row = db.execute("SELECT o.*,r.customer_name,r.original_message,r.language FROM orders o JOIN requests r ON r.id=o.request_id WHERE o.id=?", (order_id,)).fetchone()
    if row is None:
        raise HTTPException(404, "Order not found")
    return {"id": row["id"], "request_id": row["request_id"], "customer_name": row["customer_name"],
            "original_message": row["original_message"], "language": row["language"], "items": json.loads(row["items_json"]),
            "warnings": json.loads(row["warnings_json"]), "total_paise": row["total_paise"], "total": row["total_paise"] / 100,
            "status": row["status"], "owner_decision": row["owner_decision"], "created_at": row["created_at"],
            "updated_at": row["updated_at"], "audit": history(order_id)}

@router.get("")
def list_orders():
    with connect() as db:
        ids = [r[0] for r in db.execute("SELECT id FROM orders ORDER BY id DESC").fetchall()]
    return {"orders": [get_order(i) for i in ids]}

@router.get("/{order_id}")
def order_detail(order_id: int):
    return get_order(order_id)

@router.put("/{order_id}/items")
def edit_items(order_id: int, payload: OrderEdit):
    current = get_order(order_id)
    if current["status"] not in ("draft", "needs_clarification", "pending_approval"):
        raise HTTPException(409, "Only an unapproved order can be edited")
    normalized = [item.model_dump() for item in payload.items]
    lines, warnings, total = build(normalized)
    clarification = any(x["stock_status"] in ("unmatched", "unit_mismatch") for x in lines)
    status = "needs_clarification" if clarification else "pending_approval"
    with connect() as db:
        db.execute("UPDATE orders SET items_json=?,warnings_json=?,total_paise=?,status=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?",
                   (json.dumps(lines), json.dumps(warnings), total, status, order_id))
    record(order_id, "items_edited", {"items": normalized, "total_paise": total, "warnings": warnings})
    return get_order(order_id)

@router.post("/{order_id}/approve")
def approve_order(order_id: int):
    order = get_order(order_id)
    if order["status"] not in ("pending_approval", "draft"):
        raise HTTPException(409, f"Order cannot be approved while status is '{order['status']}'")
    if not order["items"] or any(x["stock_status"] != "available" for x in order["items"]):
        raise HTTPException(409, "Resolve missing items, unit mismatches, and stock warnings before approval")
    # Stock is reserved atomically, so concurrent approvals cannot oversell.
    with connect() as db:
        db.execute("BEGIN IMMEDIATE")
        for item in order["items"]:
            changed = db.execute("UPDATE products SET stock=stock-? WHERE id=? AND stock>=? AND active=1",
                                 (item["quantity"], item["product_id"], item["quantity"])).rowcount
            if changed != 1:
                db.rollback()
                raise HTTPException(409, f"Stock changed for {item['product_name']}; refresh quotation")
        db.execute("UPDATE orders SET status='approved',owner_decision='approved',updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?", (order_id,))
    record(order_id, "approved", {"total_paise": order["total_paise"]})
    return get_order(order_id)

@router.post("/{order_id}/reject")
def reject_order(order_id: int, payload: RejectInput):
    order = get_order(order_id)
    if order["status"] not in ("draft", "needs_clarification", "pending_approval"):
        raise HTTPException(409, "Only an unapproved order can be rejected")
    with connect() as db:
        db.execute("UPDATE orders SET status='rejected',owner_decision=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?", (payload.reason, order_id))
    record(order_id, "rejected", {"reason": payload.reason})
    return get_order(order_id)

@router.patch("/{order_id}/status")
def update_status(order_id: int, payload: StatusInput):
    order = get_order(order_id)
    if order["status"] != "approved":
        raise HTTPException(409, "Only an approved order can be marked completed")
    with connect() as db:
        db.execute("UPDATE orders SET status='completed',updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?", (order_id,))
    record(order_id, "status_changed", {"from": "approved", "to": "completed"})
    return get_order(order_id)
