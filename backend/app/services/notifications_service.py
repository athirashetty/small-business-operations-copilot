"""In-app notification helpers."""
from __future__ import annotations

import json
from typing import Optional

from sqlalchemy.orm import Session

from ..db.orm_models import Notification


def create_notification(
    db: Session,
    *,
    shop_id: int,
    recipient_role: str,
    title: str,
    message: str,
    category: str = "general",
    recipient_user_id: Optional[int] = None,
    link_path: Optional[str] = None,
    metadata: Optional[dict] = None,
) -> Notification:
    notif = Notification(
        shop_id=shop_id,
        recipient_user_id=recipient_user_id,
        recipient_role=recipient_role,
        title=title,
        message=message,
        category=category,
        link_path=link_path,
        metadata_json=json.dumps(metadata or {}, ensure_ascii=False),
    )
    db.add(notif)
    return notif
