from difflib import SequenceMatcher
from ..database import connect

def list_products() -> list[dict]:
    with connect() as db:
        rows = db.execute("SELECT id,name,unit,price_paise,stock,active FROM products WHERE active=1 ORDER BY name").fetchall()
    return [{**dict(r), "unit_price": r["price_paise"] / 100, "active": bool(r["active"])} for r in rows]

def find_product(name: str) -> dict | None:
    key = " ".join(name.casefold().strip().split())
    products = list_products()
    exact = [p for p in products if p["name"].casefold() == key]
    if exact:
        return exact[0]
    # Alias-free normalization only; never silently choose a fuzzy match.
    close = [p for p in products if SequenceMatcher(None, key, p["name"].casefold()).ratio() >= .86]
    return close[0] if len(close) == 1 else None
