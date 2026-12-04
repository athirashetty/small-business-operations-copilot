from .inventory import find_product

def build(items: list[dict]) -> tuple[list[dict], list[str], int]:
    lines, warnings, total = [], [], 0
    for item in items:
        product = find_product(item["product_name"])
        if not product:
            warnings.append(f"No unambiguous inventory match for '{item['product_name']}'. Please review it.")
            lines.append({"requested_product": item["product_name"], "product_id": None, "product_name": None,
                          "quantity": item["quantity"], "unit": item["unit"], "unit_price_paise": None,
                          "line_total_paise": None, "stock_status": "unmatched", "confidence": item.get("confidence", 1)})
            continue
        if item["unit"].casefold() != product["unit"].casefold():
            warnings.append(f"Unit mismatch for {product['name']}: requested {item['unit']}, sold by {product['unit']}.")
            lines.append({"requested_product": item["product_name"], "product_id": product["id"], "product_name": product["name"],
                          "quantity": item["quantity"], "unit": item["unit"], "unit_price_paise": None,
                          "line_total_paise": None, "stock_status": "unit_mismatch", "confidence": item.get("confidence", 1)})
            continue
        # Quantities may be fractional for weight/liquid but all arithmetic stays integer paise.
        line_total = round(product["price_paise"] * item["quantity"])
        available = item["quantity"] <= product["stock"]
        stock_status = "available" if available else "insufficient"
        if not available:
            warnings.append(f"Insufficient stock for {product['name']}: requested {item['quantity']:g} {product['unit']}, available {product['stock']:g}.")
        total += line_total
        lines.append({"requested_product": item["product_name"], "product_id": product["id"], "product_name": product["name"],
                      "quantity": item["quantity"], "unit": product["unit"], "unit_price_paise": product["price_paise"],
                      "line_total_paise": line_total, "stock_status": stock_status, "confidence": item.get("confidence", 1)})
    return lines, warnings, total
