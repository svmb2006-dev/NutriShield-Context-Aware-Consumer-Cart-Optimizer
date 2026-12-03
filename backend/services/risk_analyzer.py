"""
Rule-based, context-aware ingredient risk analysis engine for NutriShield.
Evaluates ingredient lists and nutrition values against a user's health profile
and produces clear, plain-English explanations for every flagged ingredient.
"""

import re

# Comprehensive rule dictionary covering common additives, hidden sugars, unhealthy fats,
# sodium boosters, food dyes, preservatives, allergens, and diet conflicts.
INGREDIENT_RULES = [
    # --- Sugars & High-Glycemic Sweeteners ---
    {
        "name": "High Fructose Corn Syrup",
        "patterns": [r"\bhigh fructose corn syrup\b", r"\bhfcs\b"],
        "category": "Added Sugar",
        "base_severity": "High",
        "base_penalty": 18,
        "escalate_conditions": ["diabetes", "heart_disease", "child_friendly"],
        "diet_conflicts": ["low_carb", "clean_label"],
        "explanation": (
            "Highly processed liquid sweetener linked to rapid blood glucose spikes, "
            "insulin resistance, and elevated triglyceride levels."
        ),
    },
    {
        "name": "Maltodextrin",
        "patterns": [r"\bmaltodextrin\b"],
        "category": "Hidden Glycemic Additive",
        "base_severity": "Moderate",
        "base_penalty": 12,
        "escalate_conditions": ["diabetes"],
        "diet_conflicts": ["low_carb", "clean_label"],
        "explanation": (
            "Refined starch additive with a higher glycemic index than table sugar, "
            "causing sharp blood sugar spikes even in products labeled low-sugar."
        ),
    },
    {
        "name": "Added Sugar / Corn Syrup",
        "patterns": [
            r"\b(?:invert sugar syrup|invert syrup|corn syrup|glucose syrup|dextrose|sucrose)\b",
            r"(?<!no added )(?<!no )\bsugar\b",
        ],
        "category": "Added Sugar",
        "base_severity": "Moderate",
        "base_penalty": 10,
        "escalate_conditions": ["diabetes", "child_friendly"],
        "diet_conflicts": ["low_carb"],
        "explanation": (
            "Added simple sugar contributes empty calories and raises blood glucose levels; "
            "frequent intake increases metabolic and dental risks."
        ),
    },
    # --- Artificial Sweeteners ---
    {
        "name": "Aspartame",
        "patterns": [r"\baspartame\b"],
        "category": "Artificial Sweetener",
        "base_severity": "Moderate",
        "base_penalty": 12,
        "escalate_conditions": ["child_friendly"],
        "diet_conflicts": ["clean_label"],
        "explanation": (
            "Synthetic non-nutritive sweetener; best limited in clean-label and children's diets "
            "and must be avoided by individuals with PKU."
        ),
    },
    {
        "name": "Acesulfame Potassium (Ace-K)",
        "patterns": [r"\bacesulfame potassium\b", r"\bacesulfame k\b", r"\bace-k\b"],
        "category": "Artificial Sweetener",
        "base_severity": "Moderate",
        "base_penalty": 10,
        "escalate_conditions": ["child_friendly"],
        "diet_conflicts": ["clean_label"],
        "explanation": (
            "Artificial sweetener often blended with other sweeteners in ultra-processed drinks; "
            "may alter gut microbiome balance when consumed regularly."
        ),
    },
    {
        "name": "Sucralose",
        "patterns": [r"\bsucralose\b"],
        "category": "Artificial Sweetener",
        "base_severity": "Low",
        "base_penalty": 7,
        "escalate_conditions": ["child_friendly"],
        "diet_conflicts": ["clean_label"],
        "explanation": (
            "Chlorinated artificial sweetener; while zero-calorie, frequent consumption is "
            "discouraged for clean-label and child-focused diets."
        ),
    },
    # --- Unhealthy Oils & Fats ---
    {
        "name": "Partially Hydrogenated Oil",
        "patterns": [r"\bpartially hydrogenated\b", r"\bhydrogenated vegetable oil\b"],
        "category": "Trans Fat Source",
        "base_severity": "High",
        "base_penalty": 24,
        "escalate_conditions": ["heart_disease", "diabetes", "hypertension"],
        "diet_conflicts": ["clean_label"],
        "explanation": (
            "Primary source of industrial trans fats, which raise LDL ('bad') cholesterol, "
            "lower HDL ('good') cholesterol, and increase cardiovascular risk."
        ),
    },
    {
        "name": "Palm Oil",
        "patterns": [r"\bpalm oil\b", r"\bpalmolein\b"],
        "category": "Saturated Fat",
        "base_severity": "Moderate",
        "base_penalty": 12,
        "escalate_conditions": ["heart_disease"],
        "diet_conflicts": ["clean_label"],
        "explanation": (
            "High in saturated fat (~50% palmitic acid); regular consumption in packaged snacks "
            "and spreads can elevate LDL cholesterol."
        ),
    },
    # --- Refined Grains ---
    {
        "name": "Refined Wheat Flour (Maida)",
        "patterns": [r"\brefined wheat flour\b", r"\bmaida\b", r"\benriched bleached flour\b"],
        "category": "Refined Carbohydrate",
        "base_severity": "Moderate",
        "base_penalty": 10,
        "escalate_conditions": ["diabetes", "celiac"],
        "allergy_triggers": ["gluten"],
        "diet_conflicts": ["low_carb"],
        "explanation": (
            "Stripped of bran and fiber during processing, leading to fast digestion and blood "
            "sugar spikes; also contains gluten."
        ),
    },
    # --- Sodium Boosters, Preservatives & Flavor Enhancers ---
    {
        "name": "Monosodium Glutamate (MSG)",
        "patterns": [r"\bmonosodium glutamate\b", r"\bmsg\b", r"\be621\b"],
        "category": "Flavor Enhancer",
        "base_severity": "Moderate",
        "base_penalty": 12,
        "escalate_conditions": ["hypertension", "kidney_health", "child_friendly"],
        "diet_conflicts": ["clean_label"],
        "explanation": (
            "Sodium-based savory flavor enhancer common in ultra-processed snacks and noodles; "
            "adds to cumulative sodium load and may cause sensitivity in some individuals."
        ),
    },
    {
        "name": "Sodium Nitrite",
        "patterns": [r"\bsodium nitrite\b", r"\be250\b"],
        "category": "Chemical Preservative",
        "base_severity": "High",
        "base_penalty": 20,
        "escalate_conditions": ["hypertension", "heart_disease", "child_friendly"],
        "diet_conflicts": ["clean_label"],
        "explanation": (
            "Curing preservative used in processed meats that can form nitrosamines under high "
            "heat and adds sodium load."
        ),
    },
    {
        "name": "Sodium Benzoate / Potassium Benzoate",
        "patterns": [r"\bsodium benzoate\b", r"\bpotassium benzoate\b", r"\be211\b"],
        "category": "Synthetic Preservative",
        "base_severity": "Moderate",
        "base_penalty": 12,
        "escalate_conditions": ["hypertension", "child_friendly"],
        "diet_conflicts": ["clean_label"],
        "explanation": (
            "Synthetic beverage/sauce preservative; when combined with Vitamin C (ascorbic acid) "
            "under heat or light, it can form trace benzene and may worsen hyperactivity in children."
        ),
    },
    {
        "name": "Potassium Sorbate",
        "patterns": [r"\bpotassium sorbate\b", r"\be202\b"],
        "category": "Synthetic Preservative",
        "base_severity": "Low",
        "base_penalty": 6,
        "escalate_conditions": [],
        "diet_conflicts": ["clean_label"],
        "explanation": (
            "Synthetic mold inhibitor used to extend shelf life in packaged dairy and sauces; "
            "avoided in minimally processed clean-label foods."
        ),
    },
    {
        "name": "BHA / BHT / TBHQ",
        "patterns": [r"\bbha\b", r"\bbht\b", r"\btbhq\b"],
        "category": "Synthetic Antioxidant",
        "base_severity": "High",
        "base_penalty": 16,
        "escalate_conditions": ["child_friendly"],
        "diet_conflicts": ["clean_label"],
        "explanation": (
            "Petroleum-derived synthetic antioxidant preservative used to stop oil rancidity; "
            "flagged by consumer health groups for precautionary avoidance."
        ),
    },
    {
        "name": "Phosphoric Acid / Sodium Phosphate",
        "patterns": [r"\bphosphoric acid\b", r"\bsodium phosphate\b", r"\bphosphates?\b"],
        "category": "Phosphate Additive",
        "base_severity": "Moderate",
        "base_penalty": 12,
        "escalate_conditions": ["kidney_health", "hypertension"],
        "diet_conflicts": ["clean_label"],
        "explanation": (
            "Inorganic phosphate additive rapidly absorbed by the body; excess intake strains "
            "kidney function and may reduce bone mineral density over time."
        ),
    },
    # --- Artificial Food Dyes & Colors ---
    {
        "name": "Artificial Food Dyes (Red 40 / Yellow 5 / Yellow 6)",
        "patterns": [r"\bred 40\b", r"\byellow 5\b", r"\byellow 6\b", r"\bblue 1\b", r"\btartrazine\b"],
        "category": "Artificial Color",
        "base_severity": "High",
        "base_penalty": 16,
        "escalate_conditions": ["child_friendly"],
        "diet_conflicts": ["clean_label"],
        "explanation": (
            "Synthetic petroleum-based food dye providing purely cosmetic color; linked to "
            "attention and behavioral sensitivity in susceptible children."
        ),
    },
    {
        "name": "Caramel Color",
        "patterns": [r"\bcaramel color\b", r"\be150[cd]?\b"],
        "category": "Artificial Color",
        "base_severity": "Low",
        "base_penalty": 7,
        "escalate_conditions": ["child_friendly"],
        "diet_conflicts": ["clean_label"],
        "explanation": (
            "Processed coloring agent; certain ammonia-processed grades (Class III/IV) can "
            "contain trace 4-MEI byproducts."
        ),
    },
    # --- Artificial Flavors, Thickeners & Stimulants ---
    {
        "name": "Artificial Flavoring",
        "patterns": [r"\bartificial [\w\s]*flavor(?:ing|s)?\b", r"\bartificial vanillin\b"],
        "category": "Artificial Flavor",
        "base_severity": "Low",
        "base_penalty": 6,
        "escalate_conditions": ["child_friendly"],
        "diet_conflicts": ["clean_label"],
        "explanation": (
            "Lab-synthesized flavor compounds used in place of real fruit, spices, or extracts; "
            "indicates an ultra-processed formulation."
        ),
    },
    {
        "name": "Carrageenan",
        "patterns": [r"\bcarrageenan\b"],
        "category": "Thickener / Stabilizer",
        "base_severity": "Low",
        "base_penalty": 6,
        "escalate_conditions": [],
        "diet_conflicts": ["clean_label"],
        "explanation": (
            "Seaweed-derived emulsifier/thickener used in dairy and shakes; some sensitive "
            "individuals report digestive bloating or gut irritation."
        ),
    },
    {
        "name": "Caffeine",
        "patterns": [r"\bcaffeine\b"],
        "category": "Stimulant",
        "base_severity": "Low",
        "base_penalty": 6,
        "escalate_conditions": ["child_friendly", "hypertension"],
        "diet_conflicts": [],
        "explanation": (
            "Central nervous system stimulant that can temporarily raise blood pressure and "
            "disrupt sleep, especially unsuitable for children."
        ),
    },
    # --- Allergens & Dietary Triggers ---
    {
        "name": "Dairy / Milk Ingredients",
        "patterns": [r"\bmilk\b", r"\bwhey\b", r"\bcasein\b", r"\blactose\b", r"\bcream\b", r"\bbutter\b"],
        "category": "Allergen / Dairy",
        "base_severity": "Low",
        "base_penalty": 0,  # Only penalized when profile has dairy allergy, lactose intolerance, or vegan diet
        "escalate_conditions": ["lactose_intolerance"],
        "allergy_triggers": ["dairy"],
        "diet_conflicts": ["vegan"],
        "only_when_triggered": True,
        "explanation": (
            "Contains milk-derived proteins or lactose, which can trigger allergic reactions, "
            "lactose intolerance symptoms, or conflict with a vegan diet."
        ),
    },
    {
        "name": "Gluten / Wheat Grain",
        "patterns": [r"\bwheat\b", r"\bbarley\b", r"\brye\b", r"\bgluten\b", r"\bmaida\b"],
        "category": "Allergen / Gluten",
        "base_severity": "Low",
        "base_penalty": 0,
        "escalate_conditions": ["celiac"],
        "allergy_triggers": ["gluten"],
        "diet_conflicts": [],
        "only_when_triggered": True,
        "explanation": (
            "Contains gluten proteins that cause autoimmune intestinal damage in people with "
            "celiac disease or trigger wheat allergy reactions."
        ),
    },
    {
        "name": "Soy / Soy Lecithin",
        "patterns": [r"\bsoy\b", r"\bsoya\b"],
        "category": "Allergen / Soy",
        "base_severity": "Low",
        "base_penalty": 0,
        "escalate_conditions": [],
        "allergy_triggers": ["soy"],
        "diet_conflicts": [],
        "only_when_triggered": True,
        "explanation": (
            "Derived from soybeans, one of the major food allergens listed in your health profile."
        ),
    },
    {
        "name": "Peanuts",
        "patterns": [r"\bpeanut(?:s)?\b"],
        "category": "Allergen / Peanut",
        "base_severity": "Low",
        "base_penalty": 0,
        "escalate_conditions": [],
        "allergy_triggers": ["peanuts"],
        "diet_conflicts": [],
        "only_when_triggered": True,
        "explanation": (
            "Contains peanuts, which can cause severe anaphylactic reactions for peanut-allergic shoppers."
        ),
    },
    {
        "name": "Tree Nuts (Hazelnuts / Almonds / Cashews)",
        "patterns": [r"\bhazelnut(?:s)?\b", r"\balmond(?:s)?\b", r"\bcashew(?:s)?\b", r"\bwalnut(?:s)?\b"],
        "category": "Allergen / Tree Nuts",
        "base_severity": "Low",
        "base_penalty": 0,
        "escalate_conditions": [],
        "allergy_triggers": ["tree_nuts"],
        "diet_conflicts": [],
        "only_when_triggered": True,
        "explanation": (
            "Contains tree nuts, flagged as a critical allergen based on your active profile."
        ),
    },
    {
        "name": "Eggs",
        "patterns": [r"\begg(?:s)?\b", r"\balbumin\b"],
        "category": "Allergen / Egg",
        "base_severity": "Low",
        "base_penalty": 0,
        "escalate_conditions": [],
        "allergy_triggers": ["eggs"],
        "diet_conflicts": ["vegan"],
        "only_when_triggered": True,
        "explanation": (
            "Contains egg ingredients, which conflict with an egg allergy or vegan dietary preference."
        ),
    },
    {
        "name": "Sulfites",
        "patterns": [r"\bsulfite(?:s)?\b", r"\bsulphite(?:s)?\b", r"\bmetabisulfite\b"],
        "category": "Allergen / Preservative",
        "base_severity": "Low",
        "base_penalty": 0,
        "escalate_conditions": [],
        "allergy_triggers": ["sulfites"],
        "diet_conflicts": ["clean_label"],
        "only_when_triggered": True,
        "explanation": (
            "Sulfur-based preservative that can trigger asthma or allergic reactions in sensitive shoppers."
        ),
    },
    {
        "name": "Animal Meat / Poultry",
        "patterns": [r"\bchicken\b", r"\bbeef\b", r"\bpork\b", r"\bgelatin\b"],
        "category": "Dietary Conflict",
        "base_severity": "Low",
        "base_penalty": 0,
        "escalate_conditions": [],
        "allergy_triggers": [],
        "diet_conflicts": ["vegetarian", "vegan"],
        "only_when_triggered": True,
        "explanation": (
            "Contains animal-derived meat or gelatin, which conflicts with your vegetarian/vegan diet."
        ),
    },
]

CONDITION_LABELS = {
    "diabetes": "Diabetes",
    "hypertension": "Hypertension",
    "heart_disease": "Heart Health",
    "celiac": "Celiac / Gluten Free",
    "lactose_intolerance": "Lactose Intolerance",
    "kidney_health": "Kidney Health",
    "child_friendly": "Child-Friendly",
}

SEVERITY_RANK = {"Critical": 4, "High": 3, "Moderate": 2, "Low": 1}

POSITIVE_RULES = [
    ("Whole Grains & Millets", r"\bwhole\s*grain\b|\bwhole\s*wheat\b|\brolled\s*oats\b|\bmillet\b|\bbrown\s*rice\b|\boas?ts\b", "Provides natural dietary fiber for steady energy and digestive health."),
    ("Nuts & Seeds", r"\balmonds?\b|\bwalnuts?\b|\bflaxseeds?\b|\bpumpkin\s*seeds?\b|\bsunflower\s*seeds?\b|\bchia\b", "Rich in plant protein, omega fatty acids, and micronutrients."),
    ("Real Fruit / Coconut", r"\btender\s*coconut\b|\bfruit\s*puree\b|\bpapaya\b|\bmango\b|\bapple\b|\blemon\b", "Contains real fruit or natural coconut electrolytes."),
    ("Healthy Oils", r"\bolive\s*oil\b|\bsunflower\s*oil\b|\bjojoba\b", "Uses lighter plant-based oils instead of hydrogenated trans fats."),
    ("Beneficial Skin Actives", r"\bniacinamide\b|\bpanthenol\b|\bhyaluronic\b|\bsalicylic\s*acid\b|\bzinc\s*pca\b|\bvitamin\s*c\b|\btocopheryl\b|\bascorbyl\b", "Contains proven dermatological actives (e.g., Niacinamide, Panthenol, Vitamin C, or Hyaluronic Acid)."),
    ("Hydrating Humectants", r"\bglycerin\b|\baloe\b|\bplant\s*keratin\b", "Includes gentle humectants that help retain skin/hair moisture."),
    ("No Added Sugar", r"\bno\s*added\s*sugar\b|\bsugar\s*free\b", "Formulated without added refined sugars."),
]


def extract_positives(ingredients_text, flagged_ingredients, nutrition=None):
    text_lower = (ingredients_text or "").lower()
    positives = []
    for title, pat, detail in POSITIVE_RULES:
        if re.search(pat, text_lower):
            positives.append({"title": title, "detail": detail})

    if not flagged_ingredients and text_lower.strip():
        positives.append({
            "title": "Clean Ingredient List",
            "detail": "No high-risk additives, artificial dyes, or harmful preservatives detected.",
        })
    if nutrition and float(nutrition.get("fiber_g") or 0) >= 3:
        positives.append({
            "title": f"Good Fiber ({nutrition.get('fiber_g')}g/serving)",
            "detail": "Supports satiety and gut health.",
        })
    return positives


def _bump_severity(severity):
    if severity == "Low":
        return "Moderate"
    if severity == "Moderate":
        return "High"
    return severity


def analyze_ingredients(ingredients_text, profile=None, nutrition=None):
    """
    Analyze an ingredient string (and optional nutrition dict) against a user health profile.
    Returns health_score (0-100), risk_level, flagged_ingredients with clear explanations, and summary.
    """
    text_lower = (ingredients_text or "").lower()
    profile = profile or {}
    conditions = set(profile.get("conditions") or [])
    allergies = set(profile.get("allergies") or [])
    diet = profile.get("dietary_preference") or "none"

    flagged = []
    score = 100
    has_critical = False

    # Avoid false positive on "certified gluten-free" when checking gluten
    sanitized_for_gluten = re.sub(r"gluten[\s-]*free", "", text_lower)

    for rule in INGREDIENT_RULES:
        search_text = sanitized_for_gluten if rule["name"] == "Gluten / Wheat Grain" else text_lower
        matched = any(re.search(pat, search_text) for pat in rule["patterns"])
        if not matched:
            continue

        triggered_by = []
        severity = rule["base_severity"]
        penalty = rule["base_penalty"]

        # Check condition matches
        matched_conditions = [c for c in rule.get("escalate_conditions", []) if c in conditions]
        for c in matched_conditions:
            triggered_by.append(CONDITION_LABELS.get(c, c))

        # Check allergy matches (Critical)
        matched_allergies = [a for a in rule.get("allergy_triggers", []) if a in allergies]
        for a in matched_allergies:
            triggered_by.append(f"Allergy: {a.replace('_', ' ').title()}")

        # Check diet conflict
        diet_conflict = diet in rule.get("diet_conflicts", [])
        if diet_conflict:
            triggered_by.append(f"Diet: {diet.replace('_', ' ').title()}")

        if rule.get("only_when_triggered") and not triggered_by:
            continue

        if matched_allergies:
            severity = "Critical"
            penalty = max(penalty, 35)
            has_critical = True
        elif matched_conditions:
            severity = _bump_severity(severity)
            if rule.get("only_when_triggered"):
                severity = "High"
                penalty = 25
            else:
                penalty = int(round(penalty * 1.4))
        elif diet_conflict:
            if rule.get("only_when_triggered"):
                severity = "High"
                penalty = 22
            else:
                penalty += 4

        score -= penalty
        flagged.append(
            {
                "ingredient": rule["name"],
                "category": rule["category"],
                "severity": severity,
                "explanation": rule["explanation"],
                "triggered_by": triggered_by,
                "penalty": penalty,
            }
        )

    # Nutrition-level context checks (e.g. high sodium or sugar per serving)
    if nutrition:
        sugar_g = float(nutrition.get("sugar_g") or 0)
        sodium_mg = float(nutrition.get("sodium_mg") or 0)
        sat_fat_g = float(nutrition.get("saturated_fat_g") or 0)
        trans_fat_g = float(nutrition.get("trans_fat_g") or 0)

        if sugar_g >= 15:
            sev = "High" if "diabetes" in conditions else "Moderate"
            pen = 14 if "diabetes" in conditions else 8
            score -= pen
            flagged.append(
                {
                    "ingredient": f"High Sugar Content ({sugar_g}g/serving)",
                    "category": "Nutrition Threshold",
                    "severity": sev,
                    "explanation": (
                        f"Contains {sugar_g}g of sugar per serving, consuming a large fraction of "
                        "recommended daily added-sugar limits."
                    ),
                    "triggered_by": ["Diabetes"] if "diabetes" in conditions else [],
                    "penalty": pen,
                }
            )

        if sodium_mg >= 500:
            is_bp = "hypertension" in conditions or "kidney_health" in conditions
            sev = "High" if is_bp else "Moderate"
            pen = 16 if is_bp else 8
            score -= pen
            triggers = []
            if "hypertension" in conditions:
                triggers.append("Hypertension")
            if "kidney_health" in conditions:
                triggers.append("Kidney Health")
            flagged.append(
                {
                    "ingredient": f"High Sodium ({int(sodium_mg)}mg/serving)",
                    "category": "Nutrition Threshold",
                    "severity": sev,
                    "explanation": (
                        f"Provides {int(sodium_mg)}mg sodium per serving — over 20% of a standard "
                        "daily limit and especially risky for blood pressure management."
                    ),
                    "triggered_by": triggers,
                    "penalty": pen,
                }
            )

        if sat_fat_g >= 5:
            sev = "High" if "heart_disease" in conditions else "Moderate"
            pen = 14 if "heart_disease" in conditions else 7
            score -= pen
            flagged.append(
                {
                    "ingredient": f"High Saturated Fat ({sat_fat_g}g/serving)",
                    "category": "Nutrition Threshold",
                    "severity": sev,
                    "explanation": (
                        f"Contains {sat_fat_g}g saturated fat per serving, which can elevate LDL "
                        "cholesterol when eaten regularly."
                    ),
                    "triggered_by": ["Heart Health"] if "heart_disease" in conditions else [],
                    "penalty": pen,
                }
            )

        if trans_fat_g > 0:
            score -= 18
            flagged.append(
                {
                    "ingredient": f"Trans Fat ({trans_fat_g}g/serving)",
                    "category": "Nutrition Threshold",
                    "severity": "High",
                    "explanation": (
                        "Contains measurable trans fat, strongly linked to cardiovascular inflammation."
                    ),
                    "triggered_by": ["Heart Health"] if "heart_disease" in conditions else [],
                    "penalty": 18,
                }
            )

    score = max(5, min(100, int(round(score))))
    flagged.sort(key=lambda item: (-SEVERITY_RANK.get(item["severity"], 0), -item["penalty"]))

    if has_critical or score < 55:
        risk_level = "High Risk"
    elif score < 80:
        risk_level = "Caution"
    else:
        risk_level = "Safe"

    if has_critical:
        summary = "Critical allergen or severe profile conflict detected. Strongly consider a safer swap."
    elif risk_level == "High Risk":
        summary = f"Flagged {len(flagged)} health risk factor(s) that conflict with your profile."
    elif risk_level == "Caution":
        summary = f"Moderate concerns ({len(flagged)} flag(s)). Consume occasionally or try a cleaner alternative."
    else:
        summary = "Clean ingredient profile aligned well with your active health settings."

    positives = extract_positives(ingredients_text, flagged, nutrition=nutrition)

    return {
        "health_score": score,
        "risk_level": risk_level,
        "flagged_ingredients": flagged,
        "positives": positives,
        "flagged_count": len(flagged),
        "has_critical_allergen": has_critical,
        "summary": summary,
    }
