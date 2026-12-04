"""SQLite persistence and schema initialization for the prototype."""
from __future__ import annotations

import json
import os
import sqlite3
from pathlib import Path
from typing import Any

DEFAULT_DB = Path(__file__).resolve().parents[1] / "dukaan_saathi.sqlite3"
DB_PATH = Path(os.getenv("DUKAAN_DB_PATH", str(DEFAULT_DB)))

class ClosingConnection(sqlite3.Connection):
    def __exit__(self, exc_type, exc_value, traceback):
        try:
            return super().__exit__(exc_type, exc_value, traceback)
        finally:
            self.close()


def connect() -> sqlite3.Connection:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(DB_PATH, timeout=10, factory=ClosingConnection)
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA foreign_keys = ON")
    return db


def init_db() -> None:
    with connect() as db:
        db.executescript("""
        CREATE TABLE IF NOT EXISTS products (
          id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE COLLATE NOCASE,
          unit TEXT NOT NULL, price_paise INTEGER NOT NULL CHECK(price_paise >= 0),
          stock REAL NOT NULL CHECK(stock >= 0), active INTEGER NOT NULL DEFAULT 1
        );
        CREATE TABLE IF NOT EXISTS requests (
          id INTEGER PRIMARY KEY, customer_name TEXT, original_message TEXT NOT NULL,
          language TEXT NOT NULL DEFAULT 'en', extraction_json TEXT NOT NULL,
          created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
        );
        CREATE TABLE IF NOT EXISTS orders (
          id INTEGER PRIMARY KEY, request_id INTEGER NOT NULL UNIQUE REFERENCES requests(id),
          status TEXT NOT NULL CHECK(status IN ('draft','needs_clarification','pending_approval','approved','rejected','completed')),
          items_json TEXT NOT NULL, warnings_json TEXT NOT NULL, total_paise INTEGER NOT NULL DEFAULT 0,
          owner_decision TEXT, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
          updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
        );
        CREATE TABLE IF NOT EXISTS audit_events (
          id INTEGER PRIMARY KEY, order_id INTEGER NOT NULL REFERENCES orders(id),
          event_type TEXT NOT NULL, details_json TEXT NOT NULL DEFAULT '{}',
          created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
        );
        CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
        CREATE INDEX IF NOT EXISTS idx_audit_order ON audit_events(order_id, id);
        """)
        seed = [
          ("Rice", "kg", 6500, 40), ("Wheat flour", "kg", 4200, 30),
          ("Toor dal", "kg", 12500, 15), ("Sunflower oil", "bottle", 15500, 12),
          ("Sugar", "kg", 4800, 20), ("Tea", "pack", 9500, 18),
          ("Milk", "litre", 3000, 10), ("Salt", "pack", 2000, 25),
        ]
        db.executemany("INSERT OR IGNORE INTO products(name,unit,price_paise,stock) VALUES(?,?,?,?)", seed)


def row_dict(row: sqlite3.Row | None) -> dict[str, Any] | None:
    return dict(row) if row is not None else None


def decode(value: str, fallback: Any = None) -> Any:
    try:
        return json.loads(value)
    except (TypeError, json.JSONDecodeError):
        return fallback
