"""
Cost-Effectiveness & Value Analyzer for NutriShield.
Evaluates whether a grocery product on Amazon, Flipkart, or any shopping app
provides good nutritional value for its price, or if the consumer is paying
a premium price for cheap ultra-processed filler ingredients.
"""

import re

# Ingredients commonly used as cheap, low-cost fillers by food manufacturers
CHEAP_FILLER_PATTERNS = [
    ("Palm Oil / Palmolein", r"\bpalm oil\b|\bpalmolein\b"),
    ("High Fructose Corn Syrup", r"\bhigh fructose corn syrup\b|\bhfcs\b"),
    ("Refined Wheat Flour (Maida)", r"\brefined wheat flour\b|\bmaida\b|\benriched bleached flour\b"),
    ("Maltodextrin / Modified Starch", r"\bmaltodextrin\b|\bmodified (?:corn |potato |tapioca )?starch\b"),
    ("Invert Sugar / Corn Syrup", r"\binvert sugar\b|\binvert syrup\b|\bcorn syrup\b|\bglucose syrup\b"),
    ("Hydrogenated / Trans Fat Oils", r"\bpartially hydrogenated\b|\bhydrogenated vegetable oil\b"),
    ("Synthetic Dyes / Preservatives", r"\bred 40\b|\byellow 5\b|\byellow 6\b|\btbhq\b|\bbht\b|\bbha\b|\bsodium benzoate\b"),
]

# High-value, nutrient-dense wholesome ingredients
WHOLESOME_INGREDIENT_PATTERNS = [
    ("Whole Grains", r"\bwhole grain\b|\bwhole wheat\b|\brolled oats\b|\bmillets?\b|\bbrown rice\b|\bquinoa\b"),
    ("Nuts & Seeds", r"\balmonds?\b|\bwalnuts?\b|\bflaxseeds?\b|\bchia\b|\bpumpkin seeds?\b|\bsunflower seeds?\b"),
    ("Legumes & Pulses", r"\bchickpeas?\b|\blentils?\b|\bbeans?\b|\bpea protein\b"),
    ("Cold-Pressed / Healthy Oils", r"\bolive oil\b|\bcold-pressed\b|\bextra virgin\b"),
    ("Real Fruits & Veggies", r"\bberries\b|\bspinach\b|\btomato(?:es)?\b|\bgarlic\b|\bapple\b"),
]

# Category benchmark prices (in USD, and approximate INR equivalents where 1 USD ~ ₹83)
BENCHMARK_PRICES_USD = {
    "Beverages": {"low": 2.50, "avg": 3.49, "high": 4.50},
    "Breakfast & Cereals": {"low": 3.50, "avg": 4.99, "high": 6.50},
    "Snacks": {"low": 2.50, "avg": 3.79, "high": 5.00},
    "Dairy & Alternatives": {"low": 3.00, "avg": 4.19, "high": 5.50},
    "Sauces & Spreads": {"low": 2.80, "avg": 3.99, "high": 5.50},
    "Pantry & Noodles": {"low": 2.00, "avg": 3.29, "high": 5.00},
}


def analyze_cost_effectiveness(
    ingredients_text,
    price=None,
    currency="USD",
    category=None,
    health_analysis=None,
    nutrition=None,
):
    """
    Computes health verdict, cost-effectiveness score, and plain-English explanation
    comparing ingredient quality to price.
    """
    text_lower = (ingredients_text or "").lower()
    health_analysis = health_analysis or {}
    health_score = health_analysis.get("health_score", 70)
    has_critical = health_analysis.get("has_critical_allergen", False)

    # 1. Detect cheap fillers vs wholesome ingredients
    detected_fillers = []
    for label, pat in CHEAP_FILLER_PATTERNS:
        if re.search(pat, text_lower):
            detected_fillers.append(label)

    detected_wholesome = []
    for label, pat in WHOLESOME_INGREDIENT_PATTERNS:
        if re.search(pat, text_lower):
            detected_wholesome.append(label)

    # 2. Convert / normalize price for benchmark comparison
    norm_price_usd = None
    if price and price > 0:
        if currency == "INR":
            norm_price_usd = price / 83.0
        else:
            norm_price_usd = float(price)

    cat_benchmarks = BENCHMARK_PRICES_USD.get(
        category or "Snacks", {"low": 2.50, "avg": 3.80, "high": 5.00}
    )

    # 3. Compute Value / Cost-Effectiveness Score (0-100)
    # Starts from baseline health score
    value_score = health_score

    # Heavy penalty if user is paying a premium for cheap filler ingredients
    filler_penalty = len(detected_fillers) * 8
    value_score -= filler_penalty

    # Reward for real wholesome ingredients
    wholesome_bonus = min(20, len(detected_wholesome) * 7)
    value_score += wholesome_bonus

    # Price adjustment if price is available
    if norm_price_usd:
        if norm_price_usd > cat_benchmarks["high"]:
            if len(detected_fillers) >= 2:
                # Paying high price for cheap fillers = very poor value!
                value_score -= 15
            else:
                value_score -= 5
        elif norm_price_usd <= cat_benchmarks["low"] and health_score >= 65:
            # Low price + decent health score = great bargain!
            value_score += 12

    value_score = max(5, min(99, int(round(value_score))))

    # 4. Determine Health Verdict
    if has_critical or health_score < 50:
        health_verdict = "Unhealthy / High Risk"
        is_healthy = False
    elif health_score < 72:
        health_verdict = "Moderate / Caution"
        is_healthy = False
    else:
        health_verdict = "Healthy"
        is_healthy = True

    # 5. Determine Cost-Effectiveness Verdict
    if value_score >= 70:
        cost_effectiveness_verdict = "Cost-Effective"
        is_cost_effective = True
    elif value_score >= 50:
        cost_effectiveness_verdict = "Fair Value"
        is_cost_effective = True
    else:
        cost_effectiveness_verdict = "Overpriced / Poor Value"
        is_cost_effective = False

    # 6. Formulate Clear Explanation
    price_str = f"₹{int(price)}" if currency == "INR" and price else f"${price:.2f}" if price else "Current price"

    if not is_cost_effective:
        if detected_fillers:
            fillers_str = ", ".join(detected_fillers[:3])
            cost_explanation = (
                f"Poor Value: At {price_str}, you are paying a branded markup for cheap "
                f"ultra-processed fillers ({fillers_str}) rather than wholesome nutrition."
            )
        else:
            cost_explanation = (
                f"Poor Value: At {price_str}, this product delivers low nutritional density "
                "relative to its price tag."
            )
    elif value_score >= 78:
        if detected_wholesome:
            wholesome_str = ", ".join(detected_wholesome[:3])
            cost_explanation = (
                f"Cost-Effective: Excellent value at {price_str} — delivers wholesome, nutrient-dense "
                f"ingredients ({wholesome_str}) with minimal filler."
            )
        else:
            cost_explanation = (
                f"Cost-Effective: Clean ingredient formulation offered at an economical price point ({price_str})."
            )
    else:
        cost_explanation = (
            f"Fair Value: Standard market pricing ({price_str}) with an acceptable balance of ingredients."
        )

    # Combined Quick Verdict for the Buyhatke Pop-up Bar
    if not is_healthy and not is_cost_effective:
        bottom_line = f"❌ Unhealthy & Overpriced — Contains {len(detected_fillers)} cheap fillers. Switch to a cleaner alternative!"
    elif not is_healthy and is_cost_effective:
        bottom_line = "⚠️ Cheap but Unhealthy — Economical price, but contains high sugar/fillers. Better options available."
    elif is_healthy and not is_cost_effective:
        bottom_line = "ℹ️ Healthy but Expensive — Clean ingredients, but priced at a high premium."
    else:
        bottom_line = "✅ Healthy & Cost-Effective — Wholesome ingredients at a great value!"

    return {
        "is_healthy": is_healthy,
        "health_verdict": health_verdict,
        "health_score": health_score,
        "is_cost_effective": is_cost_effective,
        "cost_effectiveness_verdict": cost_effectiveness_verdict,
        "value_score": value_score,
        "cost_explanation": cost_explanation,
        "bottom_line": bottom_line,
        "detected_fillers": detected_fillers,
        "detected_wholesome": detected_wholesome,
        "price_display": price_str,
        "currency": currency,
    }
