"""
Rule-based Misleading Marketing Claims Detector for NutriShield.
Cross-checks front-of-pack marketing buzzwords against actual ingredients and nutrition data.
"""

import re

SYNTHETIC_ADDITIVES_PATTERNS = [
    ("High Fructose Corn Syrup", r"\bhigh fructose corn syrup\b|\bhfcs\b"),
    ("Artificial Food Dyes", r"\bred 40\b|\byellow 5\b|\byellow 6\b|\bblue 1\b"),
    ("Artificial Flavors", r"\bartificial [\w\s]*flavor|\bartificial vanillin\b"),
    ("Synthetic Preservatives (Benzoate/BHT/TBHQ/Nitrite)", r"\bsodium benzoate\b|\bpotassium benzoate\b|\bpotassium sorbate\b|\bbha\b|\bbht\b|\btbhq\b|\bsodium nitrite\b"),
    ("Artificial Sweeteners (Aspartame/Ace-K/Sucralose)", r"\baspartame\b|\bacesulfame\b|\bsucralose\b"),
    ("MSG", r"\bmonosodium glutamate\b|\bmsg\b"),
]

HIDDEN_SUGAR_PATTERNS = [
    ("High Fructose Corn Syrup", r"\bhigh fructose corn syrup\b|\bhfcs\b"),
    ("Maltodextrin", r"\bmaltodextrin\b"),
    ("Corn/Glucose/Invert Syrup", r"\bcorn syrup\b|\bglucose syrup\b|\binvert sugar\b|\binvert syrup\b|\bdextrose\b"),
    ("Added Sugar", r"(?<!no added )(?<!no )\bsugar\b"),
]


def _find_matches(text_lower, pattern_pairs):
    found = []
    for label, pat in pattern_pairs:
        if re.search(pat, text_lower):
            found.append(label)
    return found


def detect_misleading_claims(marketing_claims, ingredients_text, nutrition=None):
    """
    Evaluate each marketing claim against the actual ingredient list and nutrition facts.
    Returns per-claim verdict ('Misleading', 'Questionable', 'Verified') and clear rationale.
    """
    claims = marketing_claims or []
    text_lower = (ingredients_text or "").lower()
    nutrition = nutrition or {}
    sugar_g = float(nutrition.get("sugar_g") or 0)
    sodium_mg = float(nutrition.get("sodium_mg") or 0)
    sat_fat_g = float(nutrition.get("saturated_fat_g") or 0)
    trans_fat_g = float(nutrition.get("trans_fat_g") or 0)
    protein_g = float(nutrition.get("protein_g") or 0)
    fiber_g = float(nutrition.get("fiber_g") or 0)

    results = []
    misleading_count = 0
    questionable_count = 0

    for raw_claim in claims:
        claim = raw_claim.strip()
        cl = claim.lower()
        status = "Verified"
        explanation = "Supported by the ingredient list and nutrition profile."

        # 1. No Added Sugar / Sugar Free
        if "no added sugar" in cl or "sugar free" in cl or "zero sugar" in cl:
            hidden_sugars = _find_matches(text_lower, HIDDEN_SUGAR_PATTERNS)
            art_sweeteners = _find_matches(
                text_lower,
                [("Artificial Sweeteners", r"\baspartame\b|\bacesulfame\b|\bsucralose\b")],
            )
            if hidden_sugars or sugar_g > 6:
                status = "Misleading"
                details = ", ".join(hidden_sugars) if hidden_sugars else f"{sugar_g}g sugar/serving"
                explanation = (
                    f"Contradicts '{claim}': label contains {details} "
                    f"(total sugar: {sugar_g}g/serving)."
                )
            elif art_sweeteners:
                status = "Questionable"
                explanation = (
                    "Contains zero/low sugar, but relies on synthetic artificial sweeteners "
                    "(Aspartame/Acesulfame-K/Sucralose) to deliver sweetness."
                )
            else:
                explanation = f"Verified: no added or hidden sugars detected ({sugar_g}g natural sugar)."

        # 2. 100% Natural / All Natural
        elif "natural" in cl:
            synthetics = _find_matches(text_lower, SYNTHETIC_ADDITIVES_PATTERNS)
            if synthetics:
                status = "Misleading"
                explanation = (
                    f"Contradicts '{claim}': product contains synthetic or heavily processed "
                    f"additives ({', '.join(synthetics)})."
                )
            else:
                explanation = "Verified: ingredients appear minimally processed without synthetic dyes, flavors, or chemical preservatives."

        # 3. Whole Grain / Multigrain
        elif "whole grain" in cl or "multigrain" in cl:
            refined_match = re.search(
                r"\brefined wheat flour\b|\bmaida\b|\benriched bleached flour\b", text_lower
            )
            first_ingredient = text_lower.split(",")[0] if text_lower else ""
            if refined_match and ("refined" in first_ingredient or "maida" in first_ingredient):
                status = "Misleading"
                explanation = (
                    "Primary ingredient is Refined Wheat Flour (Maida) rather than whole grain, "
                    f"with only {fiber_g}g fiber per serving."
                )
            elif refined_match or fiber_g < 2.0:
                status = "Questionable"
                explanation = (
                    f"Contains refined flour or low dietary fiber ({fiber_g}g/serving), "
                    "diluting the whole-grain benefit."
                )
            else:
                explanation = f"Verified: led by whole grains with {fiber_g}g dietary fiber per serving."

        # 4. Heart Healthy / Cholesterol Free
        elif "heart healthy" in cl or "cholesterol free" in cl:
            issues = []
            if re.search(r"\bpartially hydrogenated\b", text_lower) or trans_fat_g > 0:
                issues.append("partially hydrogenated / trans fat")
            if re.search(r"\bpalm oil\b", text_lower):
                issues.append("palm oil")
            if sat_fat_g >= 4.0:
                issues.append(f"high saturated fat ({sat_fat_g}g)")
            if sodium_mg >= 350:
                issues.append(f"high sodium ({int(sodium_mg)}mg)")
            if sugar_g >= 15:
                issues.append(f"high added sugar ({sugar_g}g)")

            if issues:
                status = "Misleading"
                explanation = (
                    f"Contradicts '{claim}': contains {', '.join(issues)}, which can negatively "
                    "affect cardiovascular health."
                )
            else:
                explanation = "Verified: low in saturated fat, trans fat, and sodium."

        # 5. Low Fat / Fat Free
        elif "low fat" in cl or "fat free" in cl:
            if sugar_g >= 10 or re.search(r"\bhigh fructose corn syrup\b|\bmaltodextrin\b|\bmodified corn starch\b", text_lower):
                status = "Misleading"
                explanation = (
                    f"Classic 'low-fat halo': reduced fat is compensated with high sugar ({sugar_g}g) "
                    "or refined starches/maltodextrin."
                )
            elif sodium_mg >= 450:
                status = "Misleading"
                explanation = (
                    f"Marketed as '{claim}', yet packed with high sodium ({int(sodium_mg)}mg/serving) "
                    "and processed additives."
                )
            elif sat_fat_g >= 4.0:
                status = "Misleading"
                explanation = f"Contains {sat_fat_g}g saturated fat per serving despite '{claim}' claim."
            else:
                explanation = "Verified: genuinely low fat without excessive sugar compensation."

        # 6. High Protein / Protein Rich
        elif "protein" in cl:
            if protein_g < 8.0:
                status = "Misleading"
                explanation = (
                    f"Only {protein_g}g protein per serving (below the 8g meaningful threshold)"
                    + (f" while delivering {sugar_g}g sugar." if sugar_g > protein_g else ".")
                )
            elif sugar_g > protein_g:
                status = "Questionable"
                explanation = (
                    f"Provides {protein_g}g protein, but carries even more sugar ({sugar_g}g/serving)."
                )
            else:
                explanation = f"Verified: solid protein content ({protein_g}g/serving) with low sugar."

        # 7. Immunity Boost / Vitamin Rich
        elif "immunity" in cl or "vitamin" in cl:
            synthetics = _find_matches(text_lower, SYNTHETIC_ADDITIVES_PATTERNS)
            if sugar_g >= 14 or synthetics:
                status = "Misleading"
                explanation = (
                    f"Health-washing alert: fortified vitamins cannot offset {sugar_g}g sugar "
                    + (f"and synthetic additives ({', '.join(synthetics[:2])})." if synthetics else ".")
                )
            else:
                explanation = "Verified: clean formulation without ultra-processed sugar overload."

        # 8. Zero Trans Fat
        elif "zero trans fat" in cl or "trans fat free" in cl:
            if re.search(r"\bpartially hydrogenated\b", text_lower) or trans_fat_g > 0:
                status = "Misleading"
                explanation = (
                    "Labeling loophole detected: lists 'Partially Hydrogenated Oil' (an industrial "
                    "trans fat source) even though <0.5g/serving can legally round down to 0g."
                )
            else:
                explanation = "Verified: no partially hydrogenated oils or trans fats detected."

        # 9. Kid Friendly / Healthy Snack
        elif "kid friendly" in cl or "healthy snack" in cl:
            kid_flags = _find_matches(
                text_lower,
                [
                    ("Artificial Dyes", r"\bred 40\b|\byellow 5\b|\byellow 6\b|\bblue 1\b"),
                    ("Caffeine", r"\bcaffeine\b"),
                    ("Artificial Sweeteners", r"\baspartame\b|\bacesulfame\b|\bsucralose\b"),
                    ("MSG", r"\bmonosodium glutamate\b|\bmsg\b"),
                    ("High Fructose Corn Syrup", r"\bhigh fructose corn syrup\b"),
                ],
            )
            if kid_flags or sugar_g >= 15 or sodium_mg >= 450:
                status = "Misleading"
                reasons = kid_flags + (
                    [f"high sugar ({sugar_g}g)"] if sugar_g >= 15 else []
                ) + (
                    [f"high sodium ({int(sodium_mg)}mg)"] if sodium_mg >= 450 else []
                )
                explanation = (
                    f"Not suitable as '{claim}': contains {', '.join(reasons)}."
                )
            else:
                explanation = "Verified: free from artificial dyes, caffeine, and excessive sugar."

        if status == "Misleading":
            misleading_count += 1
        elif status == "Questionable":
            questionable_count += 1

        results.append(
            {
                "claim": claim,
                "status": status,
                "explanation": explanation,
            }
        )

    return {
        "claims": results,
        "misleading_count": misleading_count,
        "questionable_count": questionable_count,
        "has_misleading_claims": misleading_count > 0,
    }
