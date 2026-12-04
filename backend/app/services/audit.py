"""Order audit event logging inside active database transactions."""
from __future__ import annotations

import json
from typing import Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..db.orm_models import AuditEvent


def record(
    db: Session,
    *,
    shop_id: int,
    order_id: int,
    event_type: str,
    actor_user_id: Optional[int] = None,
    details: Optional[dict] = None,
) -> AuditEvent:
    event = AuditEvent(
        shop_id=shop_id,
        order_id=order_id,
        actor_user_id=actor_user_id,
        event_type=event_type,
        details_json=json.dumps(details or {}, ensure_ascii=False),
    )
    db.add(event)
    return event


def history(db: Session, order_id: int) -> list[dict]:
    rows = db.scalars(
        select(AuditEvent).where(AuditEvent.order_id == order_id).order_by(AuditEvent.id.asc())
    ).all()
    out = []
    for r in rows:
        try:
            details = json.loads(r.details_json or "{}")
        except (TypeError, json.JSONDecodeError):
            details = {}
        out.append({
            "id": r.id,
            "event_type": r.event_type,
            "actor_user_id": r.actor_user_id,
            "details": details,
            "created_at": r.created_at.isoformat() if r.created_at else None,
        })
    return out
