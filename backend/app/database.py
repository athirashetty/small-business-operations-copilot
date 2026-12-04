"""Database initialization and helper utilities."""
from __future__ import annotations

from .db import session as db_session
from .db.base import Base
from .db import orm_models  # noqa: F401


def init_db() -> None:
    """Ensure all relational tables exist on the configured engine."""
    Base.metadata.create_all(bind=db_session.engine)
