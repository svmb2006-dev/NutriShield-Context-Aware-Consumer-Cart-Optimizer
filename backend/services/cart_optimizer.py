"""
Affordable Alternative Product Recommender & ±15% Cart Optimizer for NutriShield.
Ensures recommended basket swaps improve health score while keeping total basket cost
strictly within [0.85 * original_cost, 1.15 * original_cost].
"""

from services.risk_analyzer import analyze_ingredients


def _score_product(product, profile):
    nutrition = {
        "sugar_g": product["sugar_g"],
        "sodium_mg": product["sodium_mg"],
        "saturated_fat_g": product["saturated_fat_g"],
        "trans_fat_g": product["trans_fat_g"],
    }
    return analyze_ingredients(product["ingredients_text"], profile=profile, nutrition=nutrition)


def find_product_alternatives(product, all_products, profile, tolerance=0.15, limit=3):
    """
    Find healthier same-category alternatives for a single product within ±15% price.
    """
    base_analysis = _score_product(product, profile)
    base_score = base_analysis["health_score"]
    base_price = float(product["price"])
    min_price = base_price * (1.0 - tolerance)
    max_price = base_price * (1.0 + tolerance)

    candidates = []
    for cand in all_products:
        if cand["id"] == product["id"] or cand["category"] != product["category"]:
            continue
        cand_price = float(cand["price"])
        if not (min_price <= cand_price <= max_price):
            continue

        cand_analysis = _score_product(cand, profile)
        score_diff = cand_analysis["health_score"] - base_score
        if score_diff <= 0:
            continue
        if cand_analysis["has_critical_allergen"] and not base_analysis["has_critical_allergen"]:
            continue

        price_diff_pct = round(((cand_price - base_price) / base_price) * 100, 1) if base_price > 0 else 0.0
        candidates.append(
            {
                "id": cand["id"],
                "name": cand["name"],
                "brand": cand["brand"],
                "category": cand["category"],
                "price": cand_price,
                "unit_size": cand["unit_size"],
                "health_score": cand_analysis["health_score"],
                "risk_level": cand_analysis["risk_level"],
                "score_improvement": score_diff,
                "price_diff": round(cand_price - base_price, 2),
                "price_diff_pct": price_diff_pct,
                "flagged_count": cand_analysis["flagged_count"],
            }
        )

    candidates.sort(key=lambda c: (-c["score_improvement"], abs(c["price_diff"])))
    return candidates[:limit]


def optimize_cart(cart_items, all_products, profile, tolerance=0.15):
    """
    Optimize an entire shopping cart by replacing risky/suboptimal items with cleaner
    same-category alternatives while strictly enforcing:
        original_total * (1 - tolerance) <= optimized_total <= original_total * (1 + tolerance)
    """
    if not cart_items:
        return {
            "original_total_cost": 0.0,
            "optimized_total_cost": 0.0,
            "cost_diff": 0.0,
            "cost_diff_pct": 0.0,
            "budget_window": {"min": 0.0, "max": 0.0, "tolerance_pct": int(tolerance * 100)},
            "within_budget_constraint": True,
            "original_avg_score": 100,
            "optimized_avg_score": 100,
            "score_gain": 0,
            "recommended_swaps": [],
        }

    # Pre-score all catalog products once for the active profile
    scored_catalog = {}
    for prod in all_products:
        scored_catalog[prod["id"]] = {
            "product": prod,
            "analysis": _score_product(prod, profile),
        }

    original_total_cost = round(
        sum(float(item["price"]) * int(item["quantity"]) for item in cart_items), 2
    )
    min_budget = round(original_total_cost * (1.0 - tolerance), 2)
    max_budget = round(original_total_cost * (1.0 + tolerance), 2)

    total_qty = sum(int(item["quantity"]) for item in cart_items)
    original_weighted_score = sum(
        scored_catalog[item["product_id"]]["analysis"]["health_score"] * int(item["quantity"])
        for item in cart_items
    )
    original_avg_score = int(round(original_weighted_score / total_qty)) if total_qty else 100

    # Gather best candidate swap options per cart item
    item_options = []
    for item in cart_items:
        qty = int(item["quantity"])
        orig_entry = scored_catalog[item["product_id"]]
        orig_prod = orig_entry["product"]
        orig_analysis = orig_entry["analysis"]

        # Only propose swaps if the item has meaningful room to improve (score < 90 or has flags)
        if orig_analysis["health_score"] >= 92 and not orig_analysis["has_critical_allergen"]:
            continue

        same_cat_candidates = []
        for cand in all_products:
            if cand["id"] == orig_prod["id"] or cand["category"] != orig_prod["category"]:
                continue
            cand_analysis = scored_catalog[cand["id"]]["analysis"]
            score_imp = cand_analysis["health_score"] - orig_analysis["health_score"]
            if score_imp < 8:
                continue
            if cand_analysis["has_critical_allergen"] and not orig_analysis["has_critical_allergen"]:
                continue

            line_cost_diff = round((float(cand["price"]) - float(orig_prod["price"])) * qty, 2)
            flags_removed = max(0, orig_analysis["flagged_count"] - cand_analysis["flagged_count"])
            same_cat_candidates.append(
                {
                    "cart_item_id": item["cart_item_id"],
                    "quantity": qty,
                    "original_product": {
                        "id": orig_prod["id"],
                        "name": orig_prod["name"],
                        "brand": orig_prod["brand"],
                        "price": float(orig_prod["price"]),
                        "health_score": orig_analysis["health_score"],
                        "risk_level": orig_analysis["risk_level"],
                    },
                    "recommended_product": {
                        "id": cand["id"],
                        "name": cand["name"],
                        "brand": cand["brand"],
                        "price": float(cand["price"]),
                        "health_score": cand_analysis["health_score"],
                        "risk_level": cand_analysis["risk_level"],
                    },
                    "score_improvement": score_imp,
                    "weighted_gain": score_imp * qty,
                    "line_cost_diff": line_cost_diff,
                    "reason": (
                        f"Eliminates {flags_removed} risk flag(s) in {orig_prod['category']}"
                        if flags_removed > 0
                        else f"Cleaner ingredient profile in {orig_prod['category']}"
                    ),
                }
            )

        if same_cat_candidates:
            # Sort candidates for this item: highest health gain, preferring smaller price increase
            same_cat_candidates.sort(key=lambda c: (-c["score_improvement"], c["line_cost_diff"]))
            item_options.append(same_cat_candidates)

    # Sort items by maximum possible weighted health improvement
    item_options.sort(key=lambda opts: -opts[0]["weighted_gain"])

    selected_swaps = []
    running_total = original_total_cost

    # Greedy selection respecting the strict ±15% total basket cost window
    for options in item_options:
        chosen = None
        for opt in options:
            projected = round(running_total + opt["line_cost_diff"], 2)
            if min_budget <= projected <= max_budget:
                chosen = opt
                break
        if chosen:
            selected_swaps.append(chosen)
            running_total = round(running_total + chosen["line_cost_diff"], 2)

    # Verify final total is strictly within [min_budget, max_budget]
    within_budget = min_budget <= running_total <= max_budget
    cost_diff = round(running_total - original_total_cost, 2)
    cost_diff_pct = (
        round((cost_diff / original_total_cost) * 100, 1) if original_total_cost > 0 else 0.0
    )

    total_weighted_gain = sum(s["weighted_gain"] for s in selected_swaps)
    optimized_avg_score = (
        int(round((original_weighted_score + total_weighted_gain) / total_qty))
        if total_qty
        else 100
    )

    return {
        "original_total_cost": original_total_cost,
        "optimized_total_cost": running_total,
        "cost_diff": cost_diff,
        "cost_diff_pct": cost_diff_pct,
        "budget_window": {
            "min": min_budget,
            "max": max_budget,
            "tolerance_pct": int(tolerance * 100),
        },
        "within_budget_constraint": within_budget,
        "original_avg_score": original_avg_score,
        "optimized_avg_score": optimized_avg_score,
        "score_gain": optimized_avg_score - original_avg_score,
        "recommended_swaps": selected_swaps,
    }
