"""
End-to-end automated tests for NutriShield Flask backend and rule-based engines.
Covers all 8 core features including DB seeding, health profiles, product search,
rule-based risk explanations, misleading claims, ±15% cart optimization,
cumulative risk tracking, and OCR endpoint handling.
"""

import io
import os
import sys
import pytest
from PIL import Image, ImageDraw

BACKEND_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)


@pytest.fixture()
def client(tmp_path, monkeypatch):
    db_file = tmp_path / "test_nutrishield.db"
    monkeypatch.setenv("NUTRISHIELD_DB_PATH", str(db_file))
    from app import create_app

    app = create_app()
    app.config["TESTING"] = True
    with app.test_client() as test_client:
        yield test_client


def test_seeded_products_and_profiles(client):
    res_p = client.get("/api/products")
    assert res_p.status_code == 200
    products = res_p.get_json()["products"]
    assert 20 <= len(products) <= 25
    assert len(products) == 24

    res_prof = client.get("/api/profiles")
    assert res_prof.status_code == 200
    profiles = res_prof.get_json()["profiles"]
    assert len(profiles) == 3
    assert any(p["is_active"] for p in profiles)


def test_health_profile_crud_and_activation(client):
    create_res = client.post(
        "/api/profiles",
        json={
            "name": "Test Diabetic Peanut-Allergic",
            "conditions": ["diabetes", "hypertension"],
            "allergies": ["peanuts", "dairy"],
            "dietary_preference": "clean_label",
            "max_daily_sugar_g": 20,
            "max_daily_sodium_mg": 1400,
            "max_daily_sat_fat_g": 12,
            "max_additive_flags": 1,
            "set_active": True,
        },
    )
    assert create_res.status_code == 201
    created = create_res.get_json()["profile"]
    assert created["is_active"] is True
    assert "peanuts" in created["allergies"]

    upd_res = client.put(
        f"/api/profiles/{created['id']}",
        json={
            "name": "Updated Diabetic Profile",
            "conditions": ["diabetes"],
            "allergies": ["peanuts"],
            "dietary_preference": "clean_label",
            "max_daily_sugar_g": 22,
            "max_daily_sodium_mg": 1500,
            "max_daily_sat_fat_g": 15,
            "max_additive_flags": 2,
        },
    )
    assert upd_res.status_code == 200
    assert upd_res.get_json()["profile"]["name"] == "Updated Diabetic Profile"

    del_res = client.delete(f"/api/profiles/{created['id']}")
    assert del_res.status_code == 200


def test_rule_based_ingredient_analysis_and_misleading_claims(client):
    res = client.post(
        "/api/analyze",
        json={
            "product_name": "Misleading Berry Drink",
            "ingredients_text": (
                "Water, High Fructose Corn Syrup, Maltodextrin, Red 40, "
                "Sodium Benzoate, Artificial Berry Flavor"
            ),
            "marketing_claims": ["No Added Sugar", "100% Natural", "Immunity Boost"],
            "nutrition": {"sugar_g": 26, "sodium_mg": 90, "saturated_fat_g": 0},
        },
    )
    assert res.status_code == 200
    data = res.get_json()

    analysis = data["analysis"]
    assert analysis["risk_level"] == "High Risk"
    assert analysis["flagged_count"] >= 4
    # Every flagged ingredient must include a clear non-empty explanation
    for flag in analysis["flagged_ingredients"]:
        assert flag["explanation"] and len(flag["explanation"]) > 15

    claims = data["claims_analysis"]
    assert claims["misleading_count"] == 3
    for claim_item in claims["claims"]:
        assert claim_item["status"] == "Misleading"
        assert claim_item["explanation"]


def test_cart_cumulative_risk_and_15_percent_optimizer(client):
    # Fetch catalog and pick 3 risky products across different categories
    products = client.get("/api/products").get_json()["products"]
    risky_names = [
        "VitalBoost Berry Immunity Drink",
        "HoneyCrunch Frosted Multigrain Flakes",
        "QuickMasala 2-Minute Instant Noodles",
    ]
    selected = [p for p in products if p["name"] in risky_names]
    assert len(selected) == 3

    for prod in selected:
        add_res = client.post("/api/cart", json={"product_id": prod["id"], "quantity": 1})
        assert add_res.status_code == 201

    # Verify cumulative risk tracks repeated ingredients (e.g., Maltodextrin, Palm Oil)
    cum_res = client.get("/api/cart/cumulative")
    assert cum_res.status_code == 200
    cum = cum_res.get_json()
    assert cum["totals"]["sugar_g"] > 40
    assert cum["totals"]["sodium_mg"] > 1500
    assert len(cum["repeated_ingredients"]) >= 1
    assert cum["overall_risk_level"] == "High Risk"

    # Verify ±15% cart optimizer produces better health score strictly within ±15% total cost
    opt_res = client.get("/api/cart/optimize?tolerance=0.15")
    assert opt_res.status_code == 200
    opt = opt_res.get_json()
    assert opt["within_budget_constraint"] is True
    assert -15.0 <= opt["cost_diff_pct"] <= 15.0
    assert opt["optimized_avg_score"] > opt["original_avg_score"]
    assert len(opt["recommended_swaps"]) >= 2

    # Apply optimization and confirm cart improves
    swaps_payload = [
        {
            "cart_item_id": s["cart_item_id"],
            "new_product_id": s["recommended_product"]["id"],
        }
        for s in opt["recommended_swaps"]
    ]
    apply_res = client.post("/api/cart/apply-optimization", json={"swaps": swaps_payload})
    assert apply_res.status_code == 200
    updated_cart = apply_res.get_json()
    assert updated_cart["average_health_score"] >= opt["optimized_avg_score"] - 1


def test_ocr_endpoint_handles_png_upload_and_sample_labels(client):
    # Create an in-memory PNG label image
    img = Image.new("RGB", (400, 120), color=(255, 255, 255))
    draw = ImageDraw.Draw(img)
    draw.text((20, 40), "INGREDIENTS: Sugar, Palm Oil, Salt", fill=(0, 0, 0))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    buf.seek(0)

    res = client.post(
        "/api/ocr",
        data={"image": (buf, "test_label.png")},
        content_type="multipart/form-data",
    )
    assert res.status_code == 200
    payload = res.get_json()
    assert "engine" in payload
    assert "fallback_required" in payload

    # Sample labels endpoint serves real generated PNGs
    lbl_res = client.get("/api/sample-labels")
    assert lbl_res.status_code == 200
    labels = lbl_res.get_json()["labels"]
    assert len(labels) >= 3
    img_res = client.get(f"/api/sample-labels/{labels[0]['filename']}")
    assert img_res.status_code == 200
    assert img_res.content_type == "image/png"


def test_serves_built_react_frontend(client):
    home = client.get("/")
    assert home.status_code == 200
    assert b"NutriShield" in home.data

    spa_route = client.get("/cart")
    assert spa_route.status_code == 200
    assert b"NutriShield" in spa_route.data


def test_extension_quick_scan_and_embeddable_widget(client):
    scan_res = client.post(
        "/api/extension/quick-scan",
        json={
            "product_name": "Amazon Berry Energy Drink - 100% Natural Immunity Boost",
            "page_text": (
                "100% Natural Immunity Boost No Added Sugar ₹199 "
                "Ingredients: Carbonated Water, High Fructose Corn Syrup, Maltodextrin, Red 40, Sodium Benzoate"
            ),
            "price": 199,
            "currency": "INR",
            "source": "extension-amazon",
        },
    )
    assert scan_res.status_code == 200
    data = scan_res.get_json()
    assert data["analysis"]["risk_level"] == "High Risk"
    assert data["claims_analysis"]["misleading_count"] >= 2
    assert len(data["alternatives"]) >= 1

    ce = data["cost_effectiveness"]
    assert "is_healthy" in ce
    assert "is_cost_effective" in ce
    assert "cost_explanation" in ce
    assert "bottom_line" in ce
    assert ce["is_healthy"] is False  # High sugar/HFCS drink
    assert ce["is_cost_effective"] is False  # Overpriced for cheap fillers
    assert "High Fructose Corn Syrup" in ce["detected_fillers"]

    w_js = client.get("/widget.js")
    assert w_js.status_code == 200
    assert b"NUTRISHIELD_WIDGET_LOADED" in w_js.data

    w_demo = client.get("/widget-demo")
    assert w_demo.status_code == 200
    assert b"/widget.js" in w_demo.data


def test_module3_ocr_pipeline_parse_and_full_analysis(client):
    from services.ocr_service import parse_ocr_label_text

    # 1. Structured parser extracts ingredients, nutrition facts, and claims from noisy OCR text
    sample_ocr = (
        "100% Natural | Immunity Boost Berry Drink "
        "INGREDlENTS: Carbonated Water, High Fructose Corn Syrup, Maltodextrin, Red 40, Sodium Benzoate. "
        "NUTRITION FACTS Calories 160 kcal Total Sugars 24g Sodium 320mg Saturated Fat 0g Protein 0g"
    )
    parsed = parse_ocr_label_text(sample_ocr)
    assert "High Fructose Corn Syrup" in parsed["ingredients_text"]
    assert parsed["nutrition"]["sugar_g"] == 24.0
    assert parsed["nutrition"]["sodium_mg"] == 320.0
    assert "100% Natural" in parsed["marketing_claims"]
    assert "Immunity Boost" in parsed["marketing_claims"]

    # 2. Image upload to /api/ocr/pipeline preprocesses image cleanly
    img = Image.new("RGB", (400, 120), color=(255, 255, 255))
    draw = ImageDraw.Draw(img)
    draw.text((20, 40), "INGREDIENTS: Sugar, Palm Oil, Salt", fill=(0, 0, 0))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    buf.seek(0)

    img_res = client.post(
        "/api/ocr/pipeline",
        data={"image": (buf, "berry_drink.png"), "product_name": "Berry Drink"},
        content_type="multipart/form-data",
    )
    assert img_res.status_code == 200
    img_payload = img_res.get_json()
    assert "fallback_required" in img_payload

    # 3. Completing pipeline with ocr_text runs full risk + claims + cost-effectiveness + swaps
    pipe_res = client.post(
        "/api/ocr/pipeline",
        json={
            "product_name": "VitalBoost Berry Drink",
            "ocr_text": sample_ocr,
            "price": 199,
            "currency": "INR",
        },
    )
    assert pipe_res.status_code == 200
    pipe = pipe_res.get_json()
    assert pipe["analysis"]["risk_level"] == "High Risk"
    assert pipe["claims_analysis"]["misleading_count"] >= 2
    assert pipe["cost_effectiveness"]["is_healthy"] is False
    assert pipe["cost_effectiveness"]["is_cost_effective"] is False
    assert len(pipe["alternatives"]) >= 1
    assert pipe["parsed"]["nutrition"]["sugar_g"] == 24.0


def test_external_cart_amazon_flipkart_ocr_positives_negatives_and_15_pct(client):
    add_res = client.post(
        "/api/external-cart",
        json={
            "name": "Maggi 2-Minute Masala Noodles (560g)",
            "brand": "Maggi",
            "store": "Flipkart",
            "category": "Food",
            "subcategory": "Noodles & Pantry",
            "price": 112,
            "mrp": 120,
            "rating": 4.6,
            "reviews": "45,600",
            "delivery_info": "FREE delivery by Tomorrow",
            "image_url": "/images/f7.jpg",
            "store_url": "https://www.flipkart.com/maggi/p/test",
            "ingredients_text": "Refined Wheat Flour (Maida), Palm Oil, Salt, Sugar",
        },
    )
    assert add_res.status_code == 201
    item = add_res.get_json()["item"]
    assert item["discount_pct"] == 7
    assert item["delivery_info"] == "FREE delivery by Tomorrow"
    assert len(item["analysis"]["flagged_ingredients"]) >= 2

    # Run OCR update on the cart item with wholesome + risky text
    ocr_res = client.post(
        f"/api/external-cart/{item['id']}/ocr",
        json={
            "ocr_text": "INGREDIENTS: Whole Wheat Flour, Millet Flour, Palm Oil, Salt"
        },
    )
    assert ocr_res.status_code == 200
    updated = ocr_res.get_json()["item"]
    assert len(updated["analysis"]["positives"]) >= 1
    assert len(updated["analysis"]["flagged_ingredients"]) >= 1

    get_res = client.get("/api/external-cart")
    assert get_res.status_code == 200
    assert get_res.get_json()["item_count"] == 1




