"""
Cumulative Ingredient Risk Tracker for NutriShield.
Tracks aggregate sugar, sodium, saturated fat, flagged additive occurrences,
and repeated risky ingredients across the user's entire shopping cart.
"""

from collections import defaultdict
from services.risk_analyzer import SEVERITY_RANK


def compute_cumulative_risk(enriched_cart_items, profile):
    """
    Aggregate nutrient totals and repeated ingredient exposures across all cart items.
    """
    profile = profile or {}
    thresholds = {
        "max_daily_sugar_g": float(profile.get("max_daily_sugar_g") or 36.0),
        "max_daily_sodium_mg": float(profile.get("max_daily_sodium_mg") or 2300.0),
        "max_daily_sat_fat_g": float(profile.get("max_daily_sat_fat_g") or 20.0),
        "max_additive_flags": int(profile.get("max_additive_flags") or 3),
    }

    total_sugar = 0.0
    total_sodium = 0.0
    total_sat_fat = 0.0
    total_additive_occurrences = 0

    ingredient_map = defaultdict(
        lambda: {"occurrences": 0, "products": [], "max_severity": "Low", "category": ""}
    )

    for item in enriched_cart_items:
        qty = int(item["quantity"])
        total_sugar += float(item["sugar_g"]) * qty
        total_sodium += float(item["sodium_mg"]) * qty
        total_sat_fat += float(item["saturated_fat_g"]) * qty

        for flag in item["analysis"]["flagged_ingredients"]:
            # Skip synthetic nutrition-threshold pseudo-flags when counting ingredient occurrences
            if flag["category"] == "Nutrition Threshold":
                continue

            total_additive_occurrences += qty
            key = flag["ingredient"]
            entry = ingredient_map[key]
            entry["occurrences"] += qty
            if item["name"] not in entry["products"]:
                entry["products"].append(item["name"])
            entry["category"] = flag["category"]
            if SEVERITY_RANK.get(flag["severity"], 0) > SEVERITY_RANK.get(entry["max_severity"], 0):
                entry["max_severity"] = flag["severity"]

    totals = {
        "sugar_g": round(total_sugar, 1),
        "sodium_mg": round(total_sodium, 1),
        "saturated_fat_g": round(total_sat_fat, 1),
        "flagged_additive_occurrences": total_additive_occurrences,
    }

    # Build repeated-ingredient warnings (appears in >= 2 items or total qty >= 2 across basket)
    repeated_ingredients = []
    ingredient_breakdown = []

    for ing_name, data in sorted(
        ingredient_map.items(), key=lambda kv: (-kv[1]["occurrences"], kv[0])
    ):
        ingredient_breakdown.append(
            {
                "ingredient": ing_name,
                "category": data["category"],
                "occurrences": data["occurrences"],
                "products": data["products"],
                "max_severity": data["max_severity"],
            }
        )
        if data["occurrences"] >= 2 or len(data["products"]) >= 2:
            repeated_ingredients.append(
                {
                    "ingredient": ing_name,
                    "category": data["category"],
                    "occurrences": data["occurrences"],
                    "products": data["products"],
                    "max_severity": data["max_severity"],
                    "cumulative_warning": (
                        f"Repeated exposure: '{ing_name}' appears {data['occurrences']} time(s) "
                        f"across {len(data['products'])} cart product(s), compounding cumulative health impact."
                    ),
                }
            )

    alerts = []
    breaches = 0

    if totals["sugar_g"] > thresholds["max_daily_sugar_g"]:
        breaches += 1
        alerts.append(
            f"Cumulative sugar ({totals['sugar_g']}g) exceeds your profile's "
            f"{thresholds['max_daily_sugar_g']}g daily threshold."
        )
    if totals["sodium_mg"] > thresholds["max_daily_sodium_mg"]:
        breaches += 1
        alerts.append(
            f"Cumulative sodium ({int(totals['sodium_mg'])}mg) exceeds your profile's "
            f"{int(thresholds['max_daily_sodium_mg'])}mg daily threshold."
        )
    if totals["saturated_fat_g"] > thresholds["max_daily_sat_fat_g"]:
        breaches += 1
        alerts.append(
            f"Cumulative saturated fat ({totals['saturated_fat_g']}g) exceeds your profile's "
            f"{thresholds['max_daily_sat_fat_g']}g daily threshold."
        )
    if totals["flagged_additive_occurrences"] > thresholds["max_additive_flags"]:
        breaches += 1
        alerts.append(
            f"Cart accumulates {totals['flagged_additive_occurrences']} flagged additive exposures "
            f"(profile limit: {thresholds['max_additive_flags']})."
        )

    if breaches >= 2 or any(r["max_severity"] == "Critical" for r in ingredient_breakdown):
        overall_risk = "High Risk"
    elif breaches == 1 or len(repeated_ingredients) >= 1:
        overall_risk = "Moderate Risk"
    else:
        overall_risk = "Low Risk"

    return {
        "overall_risk_level": overall_risk,
        "totals": totals,
        "thresholds": thresholds,
        "alerts": alerts,
        "repeated_ingredients": repeated_ingredients,
        "ingredient_breakdown": ingredient_breakdown,
    }
