import json
from ..database import connect

def record(order_id: int, event_type: str, details: dict | None = None) -> None:
    with connect() as db:
        db.execute("INSERT INTO audit_events(order_id,event_type,details_json) VALUES(?,?,?)",
                   (order_id, event_type, json.dumps(details or {}, ensure_ascii=False)))

def history(order_id: int) -> list[dict]:
    with connect() as db:
        rows = db.execute("SELECT id,event_type,details_json,created_at FROM audit_events WHERE order_id=? ORDER BY id", (order_id,)).fetchall()
    return [{"id": r["id"], "event_type": r["event_type"], "details": json.loads(r["details_json"]), "created_at": r["created_at"]} for r in rows]
