"""
NutriShield – Context-Aware Consumer Cart Optimizer
Flask REST API entry point connecting SQLite storage and rule-based health engines.
"""

import json
import os
import re
from flask import Flask, jsonify, request, send_from_directory
from flask_cors import CORS

from database import (
    get_active_or_specified_profile,
    get_connection,
    init_db,
    serialize_product,
    serialize_profile,
)
from services.cart_optimizer import find_product_alternatives, optimize_cart
from services.claim_detector import detect_misleading_claims
from services.cumulative_tracker import compute_cumulative_risk
from services.ocr_service import (
    SAMPLE_LABELS_DIR,
    ensure_sample_label_images,
    extract_text_from_image_bytes,
    fetch_image_bytes_from_url,
    parse_ocr_label_text,
)
from services.risk_analyzer import analyze_ingredients
from services.value_analyzer import analyze_cost_effectiveness


def create_app():
    app = Flask(__name__)
    CORS(app)

    init_db()
    ensure_sample_label_images()

    def _enrich_product(prod, profile):
        nutrition = {
            "sugar_g": prod["sugar_g"],
            "sodium_mg": prod["sodium_mg"],
            "saturated_fat_g": prod["saturated_fat_g"],
            "trans_fat_g": prod["trans_fat_g"],
            "protein_g": prod["protein_g"],
            "fiber_g": prod["fiber_g"],
        }
        analysis = analyze_ingredients(
            prod["ingredients_text"], profile=profile, nutrition=nutrition
        )
        claims_analysis = detect_misleading_claims(
            prod["marketing_claims"], prod["ingredients_text"], nutrition=nutrition
        )
        enriched = dict(prod)
        enriched["analysis"] = analysis
        enriched["claims_analysis"] = claims_analysis
        return enriched

    def _get_enriched_cart(conn, profile):
        rows = conn.execute(
            """
            SELECT c.id AS cart_item_id, c.quantity, p.*
            FROM cart_items c
            JOIN products p ON p.id = c.product_id
            WHERE c.profile_id = ?
            ORDER BY c.added_at DESC
            """,
            (profile["id"],),
        ).fetchall()

        items = []
        total_cost = 0.0
        total_qty = 0
        weighted_score_sum = 0

        for row in rows:
            prod = serialize_product(row)
            enriched = _enrich_product(prod, profile)
            qty = int(row["quantity"])
            line_total = round(float(prod["price"]) * qty, 2)
            total_cost += line_total
            total_qty += qty
            weighted_score_sum += enriched["analysis"]["health_score"] * qty

            enriched["cart_item_id"] = row["cart_item_id"]
            enriched["product_id"] = prod["id"]
            enriched["quantity"] = qty
            enriched["line_total"] = line_total
            items.append(enriched)

        avg_score = int(round(weighted_score_sum / total_qty)) if total_qty > 0 else 100
        return {
            "profile_id": profile["id"],
            "profile_name": profile["name"],
            "items": items,
            "item_count": total_qty,
            "total_cost": round(total_cost, 2),
            "average_health_score": avg_score,
        }

    # -------------------- HEALTH CHECK --------------------
    @app.get("/api/health")
    def health():
        return jsonify({"status": "ok", "service": "NutriShield Flask API"})

    # -------------------- HEALTH PROFILES --------------------
    @app.get("/api/profiles")
    def list_profiles():
        with get_connection() as conn:
            rows = conn.execute("SELECT * FROM health_profiles ORDER BY id ASC").fetchall()
            profiles = [serialize_profile(r) for r in rows]
        return jsonify({"profiles": profiles})

    @app.post("/api/profiles")
    def create_profile():
        data = request.get_json(silent=True) or {}
        name = (data.get("name") or "").strip()
        if not name:
            return jsonify({"error": "Profile name is required."}), 400

        set_active = bool(data.get("set_active", True))
        with get_connection() as conn:
            if set_active:
                conn.execute("UPDATE health_profiles SET is_active = 0")

            cursor = conn.execute(
                """
                INSERT INTO health_profiles
                (name, conditions, allergies, dietary_preference,
                 max_daily_sugar_g, max_daily_sodium_mg, max_daily_sat_fat_g,
                 max_additive_flags, is_active)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    name,
                    json.dumps(data.get("conditions") or []),
                    json.dumps(data.get("allergies") or []),
                    data.get("dietary_preference") or "none",
                    float(data.get("max_daily_sugar_g") or 36.0),
                    float(data.get("max_daily_sodium_mg") or 2300.0),
                    float(data.get("max_daily_sat_fat_g") or 20.0),
                    int(data.get("max_additive_flags") if data.get("max_additive_flags") is not None else 3),
                    1 if set_active else 0,
                ),
            )
            new_row = conn.execute(
                "SELECT * FROM health_profiles WHERE id = ?", (cursor.lastrowid,)
            ).fetchone()
        return jsonify({"profile": serialize_profile(new_row)}), 201

    @app.put("/api/profiles/<int:profile_id>")
    def update_profile(profile_id):
        data = request.get_json(silent=True) or {}
        name = (data.get("name") or "").strip()
        if not name:
            return jsonify({"error": "Profile name is required."}), 400

        with get_connection() as conn:
            existing = conn.execute(
                "SELECT id FROM health_profiles WHERE id = ?", (profile_id,)
            ).fetchone()
            if not existing:
                return jsonify({"error": "Profile not found."}), 404

            conn.execute(
                """
                UPDATE health_profiles
                SET name = ?, conditions = ?, allergies = ?, dietary_preference = ?,
                    max_daily_sugar_g = ?, max_daily_sodium_mg = ?,
                    max_daily_sat_fat_g = ?, max_additive_flags = ?
                WHERE id = ?
                """,
                (
                    name,
                    json.dumps(data.get("conditions") or []),
                    json.dumps(data.get("allergies") or []),
                    data.get("dietary_preference") or "none",
                    float(data.get("max_daily_sugar_g") or 36.0),
                    float(data.get("max_daily_sodium_mg") or 2300.0),
                    float(data.get("max_daily_sat_fat_g") or 20.0),
                    int(data.get("max_additive_flags") if data.get("max_additive_flags") is not None else 3),
                    profile_id,
                ),
            )
            updated = conn.execute(
                "SELECT * FROM health_profiles WHERE id = ?", (profile_id,)
            ).fetchone()
        return jsonify({"profile": serialize_profile(updated)})

    @app.delete("/api/profiles/<int:profile_id>")
    def delete_profile(profile_id):
        with get_connection() as conn:
            total = conn.execute("SELECT COUNT(*) FROM health_profiles").fetchone()[0]
            if total <= 1:
                return jsonify({"error": "Cannot delete the last remaining profile."}), 400

            row = conn.execute(
                "SELECT is_active FROM health_profiles WHERE id = ?", (profile_id,)
            ).fetchone()
            if not row:
                return jsonify({"error": "Profile not found."}), 404

            was_active = bool(row["is_active"])
            conn.execute("DELETE FROM health_profiles WHERE id = ?", (profile_id,))
            if was_active:
                conn.execute(
                    """
                    UPDATE health_profiles
                    SET is_active = 1
                    WHERE id = (SELECT id FROM health_profiles ORDER BY id ASC LIMIT 1)
                    """
                )
        return jsonify({"deleted": True})

    @app.post("/api/profiles/<int:profile_id>/activate")
    def activate_profile(profile_id):
        with get_connection() as conn:
            row = conn.execute(
                "SELECT * FROM health_profiles WHERE id = ?", (profile_id,)
            ).fetchone()
            if not row:
                return jsonify({"error": "Profile not found."}), 404

            conn.execute("UPDATE health_profiles SET is_active = 0")
            conn.execute("UPDATE health_profiles SET is_active = 1 WHERE id = ?", (profile_id,))
            updated = conn.execute(
                "SELECT * FROM health_profiles WHERE id = ?", (profile_id,)
            ).fetchone()
        return jsonify({"profile": serialize_profile(updated)})

    # -------------------- PRODUCTS --------------------
    @app.get("/api/products")
    def list_products():
        search = (request.args.get("search") or "").strip().lower()
        category = (request.args.get("category") or "").strip()
        profile_id = request.args.get("profile_id", type=int)

        with get_connection() as conn:
            profile = get_active_or_specified_profile(conn, profile_id)
            cat_rows = conn.execute(
                "SELECT DISTINCT category FROM products ORDER BY category ASC"
            ).fetchall()
            categories = [r["category"] for r in cat_rows]

            query = "SELECT * FROM products WHERE 1=1"
            params = []
            if category and category.lower() != "all":
                query += " AND category = ?"
                params.append(category)
            if search:
                query += " AND (LOWER(name) LIKE ? OR LOWER(brand) LIKE ? OR LOWER(ingredients_text) LIKE ?)"
                like = f"%{search}%"
                params.extend([like, like, like])
            query += " ORDER BY category ASC, id ASC"

            rows = conn.execute(query, params).fetchall()
            products = [_enrich_product(serialize_product(r), profile) for r in rows]

        return jsonify({"products": products, "categories": categories, "profile": profile})

    @app.get("/api/products/<int:product_id>")
    def get_product_detail(product_id):
        profile_id = request.args.get("profile_id", type=int)
        with get_connection() as conn:
            profile = get_active_or_specified_profile(conn, profile_id)
            row = conn.execute("SELECT * FROM products WHERE id = ?", (product_id,)).fetchone()
            if not row:
                return jsonify({"error": "Product not found."}), 404

            all_rows = conn.execute("SELECT * FROM products").fetchall()
            all_products = [serialize_product(r) for r in all_rows]
            prod = serialize_product(row)
            enriched = _enrich_product(prod, profile)
            enriched["alternatives"] = find_product_alternatives(
                prod, all_products, profile, tolerance=0.15, limit=3
            )

        return jsonify({"product": enriched, "profile": profile})

    # -------------------- INGREDIENT ANALYSIS & OCR --------------------
    @app.post("/api/analyze")
    def analyze_custom_ingredients():
        data = request.get_json(silent=True) or {}
        ingredients_text = (data.get("ingredients_text") or "").strip()
        if not ingredients_text:
            return jsonify({"error": "ingredients_text is required."}), 400

        product_name = (data.get("product_name") or "Custom Scanned Product").strip()
        marketing_claims = data.get("marketing_claims") or []
        nutrition = data.get("nutrition") or {}
        source = data.get("source") or "manual"
        profile_id = data.get("profile_id")

        with get_connection() as conn:
            profile = get_active_or_specified_profile(conn, profile_id)
            analysis = analyze_ingredients(
                ingredients_text, profile=profile, nutrition=nutrition
            )
            claims_analysis = detect_misleading_claims(
                marketing_claims, ingredients_text, nutrition=nutrition
            )

            conn.execute(
                """
                INSERT INTO scan_history
                (profile_id, product_name, ingredients_text, marketing_claims, source,
                 health_score, risk_level, flagged_count, misleading_claims_count)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    profile["id"] if profile else None,
                    product_name,
                    ingredients_text,
                    json.dumps(marketing_claims),
                    source,
                    analysis["health_score"],
                    analysis["risk_level"],
                    analysis["flagged_count"],
                    claims_analysis["misleading_count"],
                ),
            )

        return jsonify(
            {
                "product_name": product_name,
                "profile_name": profile["name"] if profile else "Default",
                "analysis": analysis,
                "claims_analysis": claims_analysis,
            }
        )

    @app.post("/api/ocr")
    def ocr_upload():
        if "image" not in request.files:
            return jsonify({"error": "No image file provided under field 'image'."}), 400

        file = request.files["image"]
        image_bytes = file.read()
        if not image_bytes:
            return jsonify({"error": "Uploaded image is empty."}), 400

        try:
            ocr_result = extract_text_from_image_bytes(image_bytes)
        except Exception as exc:
            return jsonify({"error": f"Failed to process uploaded image: {str(exc)}"}), 400

        return jsonify(ocr_result)

    @app.post("/api/ocr/pipeline")
    def ocr_pipeline():
        """
        Module 3 End-to-End OCR Pipeline:
        Image (file upload or image_url) / OCR Text -> Structured Label Parser
        -> Risk Analysis -> Misleading Claim Detection -> Cost-Effectiveness -> ±15% Swaps.
        """
        is_multipart = bool(request.files)
        data = request.form.to_dict() if is_multipart else (request.get_json(silent=True) or {})

        product_name = (data.get("product_name") or "OCR Scanned Label").strip()
        ocr_text = (data.get("ocr_text") or "").strip()
        image_url = (data.get("image_url") or "").strip()
        profile_id = data.get("profile_id")
        if profile_id is not None and str(profile_id).isdigit():
            profile_id = int(profile_id)
        else:
            profile_id = None

        price = data.get("price")
        try:
            price = float(price) if price not in (None, "") else None
        except (TypeError, ValueError):
            price = None
        currency = (data.get("currency") or "USD").upper()

        ocr_meta = {
            "engine": data.get("engine") or "Tesseract OCR Pipeline",
            "fallback_required": False,
        }

        if not ocr_text:
            image_bytes = None
            if "image" in request.files:
                image_bytes = request.files["image"].read()
            elif image_url:
                try:
                    image_bytes = fetch_image_bytes_from_url(image_url)
                except Exception as exc:
                    return jsonify({"error": f"Could not fetch label image URL: {str(exc)}"}), 400

            if not image_bytes:
                return jsonify({"error": "Provide an image file, image_url, or ocr_text."}), 400

            try:
                ocr_res = extract_text_from_image_bytes(image_bytes)
            except Exception as exc:
                return jsonify({"error": f"Failed to process label image: {str(exc)}"}), 400

            if ocr_res.get("fallback_required") or not ocr_res.get("extracted_text"):
                return jsonify(ocr_res)

            ocr_text = ocr_res["extracted_text"]
            ocr_meta = {
                "engine": ocr_res.get("engine"),
                "fallback_required": False,
            }

        parsed = parse_ocr_label_text(ocr_text)
        ingredients_text = parsed["ingredients_text"]

        # Merge parsed nutrition & claims with any caller-supplied overrides
        caller_claims = data.get("marketing_claims")
        if isinstance(caller_claims, str):
            try:
                caller_claims = json.loads(caller_claims)
            except Exception:
                caller_claims = [c.strip() for c in caller_claims.split(",") if c.strip()]
        claims = list(dict.fromkeys((caller_claims or []) + parsed["marketing_claims"]))

        caller_nutrition = data.get("nutrition")
        if isinstance(caller_nutrition, str):
            try:
                caller_nutrition = json.loads(caller_nutrition)
            except Exception:
                caller_nutrition = {}
        nutrition = {**parsed["nutrition"], **(caller_nutrition or {})}

        with get_connection() as conn:
            profile = get_active_or_specified_profile(conn, profile_id)
            analysis = analyze_ingredients(ingredients_text, profile=profile, nutrition=nutrition)
            claims_analysis = detect_misleading_claims(claims, ingredients_text, nutrition=nutrition)
            cost_effectiveness = analyze_cost_effectiveness(
                ingredients_text=ingredients_text,
                price=price,
                currency=currency,
                category=None,
                health_analysis=analysis,
                nutrition=nutrition,
            )

            combined_text = f"{product_name} {ingredients_text}".lower()
            inferred_category = None
            for cat, kws in CATEGORY_KEYWORDS.items():
                if any(kw in combined_text for kw in kws):
                    inferred_category = cat
                    break

            all_rows = conn.execute("SELECT * FROM products").fetchall()
            all_products = [serialize_product(r) for r in all_rows]
            alternatives = []
            target_price = float(price) if (price and currency == "USD") else None
            for cand in all_products:
                if inferred_category and cand["category"] != inferred_category:
                    continue
                if target_price and target_price > 0:
                    if not (target_price * 0.85 <= float(cand["price"]) <= target_price * 1.15):
                        continue
                cand_analysis = analyze_ingredients(
                    cand["ingredients_text"],
                    profile=profile,
                    nutrition={
                        "sugar_g": cand["sugar_g"],
                        "sodium_mg": cand["sodium_mg"],
                        "saturated_fat_g": cand["saturated_fat_g"],
                        "trans_fat_g": cand["trans_fat_g"],
                    },
                )
                if cand_analysis["health_score"] > analysis["health_score"] and not cand_analysis["has_critical_allergen"]:
                    cand_price = float(cand["price"])
                    cand_inr = int(round(cand_price * 83))
                    price_display = f"₹{cand_inr} (${cand_price:.2f})" if currency == "INR" else f"${cand_price:.2f}"
                    alternatives.append(
                        {
                            "id": cand["id"],
                            "name": cand["name"],
                            "brand": cand["brand"],
                            "category": cand["category"],
                            "price": cand_price,
                            "price_inr": cand_inr,
                            "price_display": price_display,
                            "health_score": cand_analysis["health_score"],
                            "risk_level": cand_analysis["risk_level"],
                            "score_improvement": cand_analysis["health_score"] - analysis["health_score"],
                        }
                    )
            alternatives.sort(key=lambda a: (-a["score_improvement"], a["price"]))

            conn.execute(
                """
                INSERT INTO scan_history
                (profile_id, product_name, ingredients_text, marketing_claims, source,
                 health_score, risk_level, flagged_count, misleading_claims_count)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    profile["id"] if profile else None,
                    product_name[:120],
                    ingredients_text[:1000],
                    json.dumps(claims),
                    "ocr-pipeline",
                    analysis["health_score"],
                    analysis["risk_level"],
                    analysis["flagged_count"],
                    claims_analysis["misleading_count"],
                ),
            )

        return jsonify(
            {
                "product_name": product_name,
                "profile_name": profile["name"] if profile else "Default",
                "ocr": ocr_meta,
                "parsed": parsed,
                "extracted_ingredients": ingredients_text,
                "detected_claims": claims,
                "inferred_category": inferred_category,
                "analysis": analysis,
                "claims_analysis": claims_analysis,
                "cost_effectiveness": cost_effectiveness,
                "alternatives": alternatives[:3],
            }
        )

    @app.get("/api/scans")
    def list_scans():
        profile_id = request.args.get("profile_id", type=int)
        with get_connection() as conn:
            if profile_id:
                rows = conn.execute(
                    "SELECT * FROM scan_history WHERE profile_id = ? ORDER BY id DESC LIMIT 12",
                    (profile_id,),
                ).fetchall()
            else:
                rows = conn.execute(
                    "SELECT * FROM scan_history ORDER BY id DESC LIMIT 12"
                ).fetchall()

        scans = [
            {
                "id": r["id"],
                "product_name": r["product_name"],
                "source": r["source"],
                "health_score": r["health_score"],
                "risk_level": r["risk_level"],
                "flagged_count": r["flagged_count"],
                "misleading_claims_count": r["misleading_claims_count"],
                "created_at": r["created_at"],
            }
            for r in rows
        ]
        return jsonify({"scans": scans})

    @app.get("/api/sample-labels")
    def list_sample_labels():
        labels = ensure_sample_label_images()
        return jsonify({"labels": labels})

    @app.get("/api/sample-labels/<path:filename>")
    def serve_sample_label(filename):
        ensure_sample_label_images()
        return send_from_directory(SAMPLE_LABELS_DIR, filename)

    # -------------------- SHOPPING CART --------------------
    @app.get("/api/cart")
    def get_cart():
        profile_id = request.args.get("profile_id", type=int)
        with get_connection() as conn:
            profile = get_active_or_specified_profile(conn, profile_id)
            cart_data = _get_enriched_cart(conn, profile)
        return jsonify(cart_data)

    @app.post("/api/cart")
    def add_to_cart():
        data = request.get_json(silent=True) or {}
        product_id = data.get("product_id")
        quantity = int(data.get("quantity") or 1)
        profile_id = data.get("profile_id")

        if not product_id or quantity < 1:
            return jsonify({"error": "Valid product_id and quantity >= 1 required."}), 400

        with get_connection() as conn:
            profile = get_active_or_specified_profile(conn, profile_id)
            prod = conn.execute("SELECT id FROM products WHERE id = ?", (product_id,)).fetchone()
            if not prod:
                return jsonify({"error": "Product not found."}), 404

            existing = conn.execute(
                "SELECT id, quantity FROM cart_items WHERE profile_id = ? AND product_id = ?",
                (profile["id"], product_id),
            ).fetchone()
            if existing:
                conn.execute(
                    "UPDATE cart_items SET quantity = ? WHERE id = ?",
                    (existing["quantity"] + quantity, existing["id"]),
                )
            else:
                conn.execute(
                    "INSERT INTO cart_items (profile_id, product_id, quantity) VALUES (?, ?, ?)",
                    (profile["id"], product_id, quantity),
                )
            cart_data = _get_enriched_cart(conn, profile)
        return jsonify(cart_data), 201

    @app.put("/api/cart/<int:item_id>")
    def update_cart_item(item_id):
        data = request.get_json(silent=True) or {}
        quantity = int(data.get("quantity") or 0)
        with get_connection() as conn:
            existing = conn.execute(
                "SELECT * FROM cart_items WHERE id = ?", (item_id,)
            ).fetchone()
            if not existing:
                return jsonify({"error": "Cart item not found."}), 404

            if quantity <= 0:
                conn.execute("DELETE FROM cart_items WHERE id = ?", (item_id,))
            else:
                conn.execute(
                    "UPDATE cart_items SET quantity = ? WHERE id = ?", (quantity, item_id)
                )
            profile = get_active_or_specified_profile(conn, existing["profile_id"])
            cart_data = _get_enriched_cart(conn, profile)
        return jsonify(cart_data)

    @app.delete("/api/cart/<int:item_id>")
    def remove_cart_item(item_id):
        with get_connection() as conn:
            existing = conn.execute(
                "SELECT * FROM cart_items WHERE id = ?", (item_id,)
            ).fetchone()
            if not existing:
                return jsonify({"error": "Cart item not found."}), 404
            conn.execute("DELETE FROM cart_items WHERE id = ?", (item_id,))
        return jsonify({"deleted": True})

    @app.delete("/api/cart")
    def clear_cart():
        profile_id = request.args.get("profile_id", type=int)
        with get_connection() as conn:
            profile = get_active_or_specified_profile(conn, profile_id)
            conn.execute("DELETE FROM cart_items WHERE profile_id = ?", (profile["id"],))
        return jsonify({"cleared": True})

    # -------------------- CART OPTIMIZER (±15%) & CUMULATIVE RISK --------------------
    @app.get("/api/cart/optimize")
    def get_cart_optimization():
        profile_id = request.args.get("profile_id", type=int)
        tolerance = request.args.get("tolerance", default=0.15, type=float)
        tolerance = max(0.05, min(0.25, tolerance))

        with get_connection() as conn:
            profile = get_active_or_specified_profile(conn, profile_id)
            cart_data = _get_enriched_cart(conn, profile)
            all_rows = conn.execute("SELECT * FROM products").fetchall()
            all_products = [serialize_product(r) for r in all_rows]

        plan = optimize_cart(cart_data["items"], all_products, profile, tolerance=tolerance)
        return jsonify(plan)

    @app.post("/api/cart/apply-optimization")
    def apply_cart_optimization():
        data = request.get_json(silent=True) or {}
        swaps = data.get("swaps") or []
        profile_id = data.get("profile_id")

        if not swaps:
            return jsonify({"error": "No swaps provided."}), 400

        with get_connection() as conn:
            profile = get_active_or_specified_profile(conn, profile_id)
            for swap in swaps:
                cart_item_id = swap.get("cart_item_id")
                new_product_id = swap.get("new_product_id")
                if not cart_item_id or not new_product_id:
                    continue

                item_row = conn.execute(
                    "SELECT * FROM cart_items WHERE id = ? AND profile_id = ?",
                    (cart_item_id, profile["id"]),
                ).fetchone()
                if not item_row:
                    continue

                qty = int(item_row["quantity"])
                # Merge if the recommended product is already in the cart
                target_existing = conn.execute(
                    "SELECT id, quantity FROM cart_items WHERE profile_id = ? AND product_id = ?",
                    (profile["id"], new_product_id),
                ).fetchone()

                if target_existing:
                    conn.execute(
                        "UPDATE cart_items SET quantity = ? WHERE id = ?",
                        (int(target_existing["quantity"]) + qty, target_existing["id"]),
                    )
                    conn.execute("DELETE FROM cart_items WHERE id = ?", (cart_item_id,))
                else:
                    conn.execute(
                        "UPDATE cart_items SET product_id = ? WHERE id = ?",
                        (new_product_id, cart_item_id),
                    )

            cart_data = _get_enriched_cart(conn, profile)
        return jsonify(cart_data)

    @app.get("/api/cart/cumulative")
    def get_cumulative_risk():
        profile_id = request.args.get("profile_id", type=int)
        with get_connection() as conn:
            profile = get_active_or_specified_profile(conn, profile_id)
            cart_data = _get_enriched_cart(conn, profile)
        summary = compute_cumulative_risk(cart_data["items"], profile)
        return jsonify(summary)

    # -------------------- AMAZON & FLIPKART EXTERNAL CART --------------------
    def _load_store_catalog():
        catalog_path = os.path.abspath(
            os.path.join(os.path.dirname(__file__), "..", "frontend", "src", "data", "storeCatalog.js")
        )
        if not os.path.isfile(catalog_path):
            return []
        try:
            with open(catalog_path, "r", encoding="utf-8") as f:
                raw = f.read()
            m = re.search(r"export const STORE_PRODUCTS = (\[[\s\S]*\])\s*$", raw)
            return json.loads(m.group(1)) if m else []
        except Exception:
            return []

    def _enrich_external_item(row, profile, store_catalog):
        item = {
            "id": row["id"],
            "profile_id": row["profile_id"],
            "name": row["name"],
            "brand": row["brand"],
            "store": row["store"],
            "category": row["category"],
            "subcategory": row["subcategory"],
            "price": float(row["price"]),
            "mrp": float(row["mrp"]),
            "discount_pct": int(row["discount_pct"]),
            "rating": float(row["rating"]),
            "reviews": row["reviews"],
            "delivery_info": row["delivery_info"],
            "image_url": row["image_url"],
            "store_url": row["store_url"],
            "ingredients_text": row["ingredients_text"],
            "quantity": int(row["quantity"]),
            "added_at": row["added_at"],
        }

        analysis = analyze_ingredients(item["ingredients_text"], profile=profile)
        cost_effectiveness = analyze_cost_effectiveness(
            ingredients_text=item["ingredients_text"],
            price=item["price"],
            currency="INR",
            category=item["subcategory"] or item["category"],
            health_analysis=analysis,
        )

        # Recommend similar & cost-effective products within ±15% price
        base_price = item["price"] or 200.0
        min_p = base_price * 0.85
        max_p = base_price * 1.15
        recs = []
        for cand in store_catalog:
            if cand["name"].lower() == item["name"].lower():
                continue
            cand_price = float(cand.get("price") or 0)
            within_15 = (min_p <= cand_price <= max_p) if base_price > 0 else True
            same_sub = bool(item["subcategory"] and cand.get("subcategory") == item["subcategory"])
            same_main = cand.get("mainCategory") == item["category"]
            if not (same_sub or same_main):
                continue

            cand_analysis = analyze_ingredients(cand.get("ingredients", ""), profile=profile)
            cand_ce = analyze_cost_effectiveness(
                ingredients_text=cand.get("ingredients", ""),
                price=cand_price,
                currency="INR",
                category=cand.get("subcategory"),
                health_analysis=cand_analysis,
            )
            score_diff = cand_analysis["health_score"] - analysis["health_score"]
            price_diff_pct = round(((cand_price - base_price) / base_price) * 100, 1) if base_price > 0 else 0.0

            if within_15 and (score_diff >= 0 or cand_ce["value_score"] >= cost_effectiveness["value_score"]):
                recs.append(
                    {
                        "id": cand["id"],
                        "name": cand["name"],
                        "brand": cand["brand"],
                        "store": cand["store"],
                        "subcategory": cand.get("subcategory", ""),
                        "price": cand_price,
                        "mrp": cand.get("mrp", cand_price),
                        "rating": cand.get("rating", 4.3),
                        "image": cand.get("image", ""),
                        "storeUrl": cand.get("storeUrl", ""),
                        "health_score": cand_analysis["health_score"],
                        "risk_level": cand_analysis["risk_level"],
                        "value_score": cand_ce["value_score"],
                        "is_cost_effective": cand_ce["is_cost_effective"],
                        "score_improvement": score_diff,
                        "price_diff_pct": price_diff_pct,
                        "within_15_pct": True,
                        "same_subcategory": same_sub,
                    }
                )

        recs.sort(key=lambda r: (not r["same_subcategory"], -r["health_score"], abs(r["price_diff_pct"])))
        item["analysis"] = analysis
        item["cost_effectiveness"] = cost_effectiveness
        item["similar_products"] = recs[:3]
        return item

    @app.get("/api/external-cart")
    def get_external_cart():
        profile_id = request.args.get("profile_id", type=int)
        store_catalog = _load_store_catalog()
        with get_connection() as conn:
            profile = get_active_or_specified_profile(conn, profile_id)
            rows = conn.execute(
                "SELECT * FROM external_cart_items WHERE profile_id = ? ORDER BY added_at DESC, id DESC",
                (profile["id"],),
            ).fetchall()
            items = [_enrich_external_item(r, profile, store_catalog) for r in rows]

        total_cost = round(sum(it["price"] * it["quantity"] for it in items), 2)
        total_mrp = round(sum((it["mrp"] or it["price"]) * it["quantity"] for it in items), 2)
        total_qty = sum(it["quantity"] for it in items)
        return jsonify(
            {
                "profile_id": profile["id"],
                "items": items,
                "item_count": total_qty,
                "total_cost": total_cost,
                "total_savings": round(max(0.0, total_mrp - total_cost), 2),
            }
        )

    @app.post("/api/external-cart")
    def add_external_cart_item():
        data = request.get_json(silent=True) or {}
        name = (data.get("name") or "").strip()
        if not name:
            return jsonify({"error": "Product name is required."}), 400

        profile_id = data.get("profile_id")
        price = float(data.get("price") or 0)
        mrp = float(data.get("mrp") or price)
        discount_pct = int(data.get("discount_pct") or (round(((mrp - price) / mrp) * 100) if mrp > price > 0 else 0))
        quantity = max(1, int(data.get("quantity") or 1))

        with get_connection() as conn:
            profile = get_active_or_specified_profile(conn, profile_id)
            existing = conn.execute(
                "SELECT id, quantity FROM external_cart_items WHERE profile_id = ? AND LOWER(name) = LOWER(?) AND store = ?",
                (profile["id"], name, data.get("store") or "Amazon"),
            ).fetchone()
            if existing:
                conn.execute(
                    "UPDATE external_cart_items SET quantity = ? WHERE id = ?",
                    (int(existing["quantity"]) + quantity, existing["id"]),
                )
                item_id = existing["id"]
            else:
                cur = conn.execute(
                    """
                    INSERT INTO external_cart_items
                    (profile_id, name, brand, store, category, subcategory, price, mrp, discount_pct,
                     rating, reviews, delivery_info, image_url, store_url, ingredients_text, quantity)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        profile["id"],
                        name[:160],
                        (data.get("brand") or "").strip(),
                        (data.get("store") or "Amazon").strip(),
                        (data.get("category") or "Food").strip(),
                        (data.get("subcategory") or "").strip(),
                        price,
                        mrp,
                        discount_pct,
                        float(data.get("rating") or 4.3),
                        str(data.get("reviews") or "1,200"),
                        (data.get("delivery_info") or "FREE delivery · Usually ships within 24 hours").strip(),
                        (data.get("image_url") or "").strip(),
                        (data.get("store_url") or "").strip(),
                        (data.get("ingredients_text") or "").strip(),
                        quantity,
                    ),
                )
                item_id = cur.lastrowid

            row = conn.execute("SELECT * FROM external_cart_items WHERE id = ?", (item_id,)).fetchone()
            enriched = _enrich_external_item(row, profile, _load_store_catalog())
        return jsonify({"item": enriched}), 201

    @app.put("/api/external-cart/<int:item_id>")
    def update_external_cart_item(item_id):
        data = request.get_json(silent=True) or {}
        quantity = int(data.get("quantity") or 0)
        with get_connection() as conn:
            row = conn.execute("SELECT * FROM external_cart_items WHERE id = ?", (item_id,)).fetchone()
            if not row:
                return jsonify({"error": "Cart item not found."}), 404
            if quantity <= 0:
                conn.execute("DELETE FROM external_cart_items WHERE id = ?", (item_id,))
                return jsonify({"deleted": True})
            conn.execute("UPDATE external_cart_items SET quantity = ? WHERE id = ?", (quantity, item_id))
            if "ingredients_text" in data:
                conn.execute(
                    "UPDATE external_cart_items SET ingredients_text = ? WHERE id = ?",
                    (data["ingredients_text"], item_id),
                )
        return jsonify({"updated": True})

    @app.delete("/api/external-cart/<int:item_id>")
    def delete_external_cart_item(item_id):
        with get_connection() as conn:
            conn.execute("DELETE FROM external_cart_items WHERE id = ?", (item_id,))
        return jsonify({"deleted": True})

    @app.post("/api/external-cart/<int:item_id>/ocr")
    def ocr_external_cart_item(item_id):
        """Run Module 3 OCR Pipeline on an uploaded label image (or ocr_text) for a cart item."""
        is_multipart = bool(request.files)
        data = request.form.to_dict() if is_multipart else (request.get_json(silent=True) or {})
        ocr_text = (data.get("ocr_text") or "").strip()

        if not ocr_text:
            if "image" not in request.files:
                return jsonify({"error": "Provide an image file or ocr_text."}), 400
            image_bytes = request.files["image"].read()
            if not image_bytes:
                return jsonify({"error": "Empty image uploaded."}), 400
            ocr_res = extract_text_from_image_bytes(image_bytes)
            if ocr_res.get("fallback_required") or not ocr_res.get("extracted_text"):
                return jsonify(ocr_res)
            ocr_text = ocr_res["extracted_text"]

        parsed = parse_ocr_label_text(ocr_text)
        ingredients_text = parsed["ingredients_text"]

        with get_connection() as conn:
            row = conn.execute("SELECT * FROM external_cart_items WHERE id = ?", (item_id,)).fetchone()
            if not row:
                return jsonify({"error": "Cart item not found."}), 404
            conn.execute(
                "UPDATE external_cart_items SET ingredients_text = ? WHERE id = ?",
                (ingredients_text, item_id),
            )
            updated_row = conn.execute("SELECT * FROM external_cart_items WHERE id = ?", (item_id,)).fetchone()
            profile = get_active_or_specified_profile(conn, updated_row["profile_id"])
            enriched = _enrich_external_item(updated_row, profile, _load_store_catalog())
        return jsonify({"item": enriched, "parsed": parsed})

    # -------------------- EXTENSION & EMBEDDABLE WIDGET API --------------------
    DETECTABLE_CLAIMS = [
        "No Added Sugar",
        "Sugar Free",
        "100% Natural",
        "All Natural",
        "Whole Grain",
        "Multigrain",
        "Heart Healthy",
        "Cholesterol Free",
        "Low Fat",
        "Fat Free",
        "High Protein",
        "Immunity Boost",
        "Zero Trans Fat",
        "Kid Friendly",
    ]

    CATEGORY_KEYWORDS = {
        "Beverages": ["drink", "soda", "cola", "juice", "tea", "water", "beverage", "energy"],
        "Breakfast & Cereals": ["cereal", "flakes", "oats", "granola", "muesli", "breakfast"],
        "Snacks": ["chips", "crisps", "biscuit", "cookie", "popcorn", "snack", "puff", "cracker"],
        "Dairy & Alternatives": ["yogurt", "milk", "shake", "cheese", "dairy", "butter"],
        "Sauces & Spreads": ["ketchup", "sauce", "spread", "jam", "dip", "mayo"],
        "Pantry & Noodles": ["noodle", "pasta", "ramen", "sausage", "instant", "soup"],
    }

    @app.post("/api/extension/quick-scan")
    def extension_quick_scan():
        """
        Accepts scraped product info from the Chrome Extension or Embeddable Widget
        on any third-party grocery/shopping app, auto-detects ingredients & marketing claims,
        runs personalized risk analysis, and suggests ±15% affordable catalog swaps.
        """
        data = request.get_json(silent=True) or {}
        page_title = (data.get("product_name") or data.get("page_title") or "Web Product").strip()
        raw_page_text = (data.get("page_text") or "").strip()
        ingredients_text = (data.get("ingredients_text") or "").strip()
        detected_price = data.get("price")
        profile_id = data.get("profile_id")

        # Try extracting "Ingredients: ..." block from raw page text if not directly supplied
        if not ingredients_text and raw_page_text:
            match = re.search(
                r"ingredients?\s*[:\-]\s*([^\n\r]{15,700})",
                raw_page_text,
                flags=re.IGNORECASE,
            )
            if match:
                ingredients_text = match.group(1).strip()
            else:
                ingredients_text = raw_page_text[:700]

        if not ingredients_text:
            return jsonify({"error": "No ingredients or product text detected on this page."}), 400

        # Auto-detect marketing claims mentioned on the host page or supplied explicitly
        claims = list(data.get("marketing_claims") or [])
        combined_text = f"{page_title} {raw_page_text}".lower()
        for c in DETECTABLE_CLAIMS:
            if c.lower() in combined_text and c not in claims:
                claims.append(c)

        nutrition = data.get("nutrition") or {}
        with get_connection() as conn:
            profile = get_active_or_specified_profile(conn, profile_id)
            analysis = analyze_ingredients(ingredients_text, profile=profile, nutrition=nutrition)
            claims_analysis = detect_misleading_claims(claims, ingredients_text, nutrition=nutrition)

            currency = (data.get("currency") or "USD").upper()
            cost_effectiveness = analyze_cost_effectiveness(
                ingredients_text=ingredients_text,
                price=detected_price,
                currency=currency,
                category=None,
                health_analysis=analysis,
                nutrition=nutrition,
            )

            # Infer category to recommend affordable ±15% alternatives from catalog
            inferred_category = None
            for cat, kws in CATEGORY_KEYWORDS.items():
                if any(kw in combined_text for kw in kws):
                    inferred_category = cat
                    break

            all_rows = conn.execute("SELECT * FROM products").fetchall()
            all_products = [serialize_product(r) for r in all_rows]

            alternatives = []
            target_price = float(detected_price) if (detected_price and currency == "USD") else None
            for cand in all_products:
                if inferred_category and cand["category"] != inferred_category:
                    continue
                if target_price and target_price > 0:
                    if not (target_price * 0.85 <= float(cand["price"]) <= target_price * 1.15):
                        continue
                cand_analysis = analyze_ingredients(
                    cand["ingredients_text"],
                    profile=profile,
                    nutrition={
                        "sugar_g": cand["sugar_g"],
                        "sodium_mg": cand["sodium_mg"],
                        "saturated_fat_g": cand["saturated_fat_g"],
                        "trans_fat_g": cand["trans_fat_g"],
                    },
                )
                if cand_analysis["health_score"] > analysis["health_score"] and not cand_analysis["has_critical_allergen"]:
                    cand_price = float(cand["price"])
                    cand_inr = int(round(cand_price * 83))
                    price_display = f"₹{cand_inr} (${cand_price:.2f})" if currency == "INR" else f"${cand_price:.2f}"
                    alternatives.append(
                        {
                            "id": cand["id"],
                            "name": cand["name"],
                            "brand": cand["brand"],
                            "category": cand["category"],
                            "price": cand_price,
                            "price_inr": cand_inr,
                            "price_display": price_display,
                            "health_score": cand_analysis["health_score"],
                            "risk_level": cand_analysis["risk_level"],
                            "score_improvement": cand_analysis["health_score"] - analysis["health_score"],
                        }
                    )

            alternatives.sort(key=lambda a: (-a["score_improvement"], a["price"]))

            conn.execute(
                """
                INSERT INTO scan_history
                (profile_id, product_name, ingredients_text, marketing_claims, source,
                 health_score, risk_level, flagged_count, misleading_claims_count)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    profile["id"] if profile else None,
                    page_title[:120],
                    ingredients_text[:1000],
                    json.dumps(claims),
                    data.get("source") or "extension",
                    analysis["health_score"],
                    analysis["risk_level"],
                    analysis["flagged_count"],
                    claims_analysis["misleading_count"],
                ),
            )

        return jsonify(
            {
                "product_name": page_title,
                "profile": profile,
                "extracted_ingredients": ingredients_text,
                "detected_claims": claims,
                "inferred_category": inferred_category,
                "analysis": analysis,
                "claims_analysis": claims_analysis,
                "cost_effectiveness": cost_effectiveness,
                "alternatives": alternatives[:3],
            }
        )

    static_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), "static"))

    @app.get("/widget.js")
    def serve_embeddable_widget():
        return send_from_directory(static_dir, "nutrishield-widget.js", mimetype="application/javascript")

    @app.get("/widget-demo")
    def serve_widget_demo():
        return send_from_directory(static_dir, "widget-demo.html", mimetype="text/html")

    # -------------------- SERVE BUILT REACT FRONTEND (WHEN PRESENT) --------------------
    frontend_dist = os.path.abspath(
        os.path.join(os.path.dirname(__file__), "..", "frontend", "dist")
    )

    @app.get("/", defaults={"path": ""})
    @app.get("/<path:path>")
    def serve_frontend(path):
        if path.startswith("api/"):
            return jsonify({"error": "Not found."}), 404
        if os.path.isdir(frontend_dist):
            target = os.path.join(frontend_dist, path)
            if path and os.path.isfile(target):
                return send_from_directory(frontend_dist, path)
            index_file = os.path.join(frontend_dist, "index.html")
            if os.path.isfile(index_file):
                return send_from_directory(frontend_dist, "index.html")
        return jsonify(
            {
                "service": "NutriShield Flask API",
                "status": "running",
                "hint": "Run 'npm run dev' or 'npm run build' in nutrishield/frontend to view the UI.",
            }
        )

    return app


app = create_app()

if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5000))
    debug = os.environ.get("FLASK_DEBUG", "0") == "1"
    app.run(host="127.0.0.1", port=port, debug=debug)
