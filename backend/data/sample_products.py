"""
24 sample grocery products across 6 categories for NutriShield.
Each category contains mainstream products with risky ingredients / misleading claims
alongside cleaner, healthier alternatives priced within +/- 15%.
"""

SAMPLE_PRODUCTS = [
    # ===================== 1. BEVERAGES (4 products) =====================
    {
        "name": "VitalBoost Berry Immunity Drink",
        "brand": "ZestPop",
        "category": "Beverages",
        "price": 3.49,
        "unit_size": "500ml",
        "ingredients_text": (
            "Carbonated Water, High Fructose Corn Syrup, Maltodextrin, Citric Acid, "
            "Red 40, Sodium Benzoate, Artificial Berry Flavor, Acesulfame Potassium, "
            "Ascorbic Acid (Vitamin C)"
        ),
        "marketing_claims": ["Immunity Boost", "100% Natural", "No Added Sugar"],
        "calories": 160,
        "sugar_g": 28.0,
        "sodium_mg": 95,
        "saturated_fat_g": 0.0,
        "trans_fat_g": 0.0,
        "protein_g": 0.0,
        "fiber_g": 0.0,
    },
    {
        "name": "SparkleCola Zero Diet Soda",
        "brand": "FizzMax",
        "category": "Beverages",
        "price": 2.99,
        "unit_size": "600ml",
        "ingredients_text": (
            "Carbonated Water, Caramel Color, Phosphoric Acid, Aspartame, "
            "Potassium Benzoate, Caffeine, Natural and Artificial Flavors, Acesulfame Potassium"
        ),
        "marketing_claims": ["Sugar Free", "Kid Friendly"],
        "calories": 0,
        "sugar_g": 0.0,
        "sodium_mg": 65,
        "saturated_fat_g": 0.0,
        "trans_fat_g": 0.0,
        "protein_g": 0.0,
        "fiber_g": 0.0,
    },
    {
        "name": "PureLeaf Unsweetened Hibiscus Berry Tea",
        "brand": "GreenMeadow",
        "category": "Beverages",
        "price": 3.69,
        "unit_size": "500ml",
        "ingredients_text": (
            "Filtered Water, Organic Hibiscus Petals, Brewed Green Tea Leaves, "
            "Real Blackberry Puree, Lemon Juice"
        ),
        "marketing_claims": ["100% Natural", "No Added Sugar"],
        "calories": 15,
        "sugar_g": 2.0,
        "sodium_mg": 10,
        "saturated_fat_g": 0.0,
        "trans_fat_g": 0.0,
        "protein_g": 0.0,
        "fiber_g": 0.5,
    },
    {
        "name": "FreshFizz Sparkling Lemon Mint Water",
        "brand": "PureSpring",
        "category": "Beverages",
        "price": 3.19,
        "unit_size": "600ml",
        "ingredients_text": (
            "Sparkling Spring Water, Cold-Pressed Lemon Juice, Fresh Mint Extract"
        ),
        "marketing_claims": ["100% Natural", "Sugar Free"],
        "calories": 5,
        "sugar_g": 0.5,
        "sodium_mg": 5,
        "saturated_fat_g": 0.0,
        "trans_fat_g": 0.0,
        "protein_g": 0.0,
        "fiber_g": 0.0,
    },

    # ===================== 2. BREAKFAST & CEREALS (4 products) =====================
    {
        "name": "HoneyCrunch Frosted Multigrain Flakes",
        "brand": "MorningStar Foods",
        "category": "Breakfast & Cereals",
        "price": 4.99,
        "unit_size": "450g",
        "ingredients_text": (
            "Refined Wheat Flour (Maida), Sugar, High Fructose Corn Syrup, Palm Oil, "
            "Corn Grits, Whole Oats (6%), Maltodextrin, Salt, Yellow 5, Yellow 6, "
            "BHT (Preservative), Artificial Honey Flavor"
        ),
        "marketing_claims": ["Whole Grain", "Heart Healthy", "Kid Friendly"],
        "calories": 190,
        "sugar_g": 18.0,
        "sodium_mg": 380,
        "saturated_fat_g": 4.5,
        "trans_fat_g": 0.0,
        "protein_g": 3.0,
        "fiber_g": 1.0,
    },
    {
        "name": "ChocoFit Protein Breakfast Granola",
        "brand": "FitFuel",
        "category": "Breakfast & Cereals",
        "price": 5.49,
        "unit_size": "400g",
        "ingredients_text": (
            "Rolled Oats, Sugar, Palm Oil, Glucose Syrup, Soy Protein Isolate, "
            "Cocoa Powder, Milk Solids, Artificial Chocolate Flavor, Soy Lecithin, TBHQ"
        ),
        "marketing_claims": ["High Protein", "100% Natural", "Low Fat"],
        "calories": 240,
        "sugar_g": 16.0,
        "sodium_mg": 210,
        "saturated_fat_g": 5.0,
        "trans_fat_g": 0.0,
        "protein_g": 6.0,
        "fiber_g": 2.5,
    },
    {
        "name": "HarvestGold 100% Whole Grain Rolled Oats",
        "brand": "EarthGrain",
        "category": "Breakfast & Cereals",
        "price": 4.59,
        "unit_size": "500g",
        "ingredients_text": "100% Whole Grain Rolled Oats (Certified Gluten-Free)",
        "marketing_claims": ["Whole Grain", "Heart Healthy", "100% Natural"],
        "calories": 150,
        "sugar_g": 1.0,
        "sodium_mg": 0,
        "saturated_fat_g": 0.5,
        "trans_fat_g": 0.0,
        "protein_g": 6.0,
        "fiber_g": 5.0,
    },
    {
        "name": "Seed & Cinnamon Unsweetened Muesli",
        "brand": "PureHarvest",
        "category": "Breakfast & Cereals",
        "price": 5.69,
        "unit_size": "450g",
        "ingredients_text": (
            "Whole Grain Oats, Pumpkin Seeds, Flaxseeds, Sunflower Seeds, "
            "Ceylon Cinnamon, Dried Apple Pieces"
        ),
        "marketing_claims": ["Whole Grain", "No Added Sugar", "Heart Healthy"],
        "calories": 175,
        "sugar_g": 3.0,
        "sodium_mg": 15,
        "saturated_fat_g": 1.0,
        "trans_fat_g": 0.0,
        "protein_g": 9.0,
        "fiber_g": 6.5,
    },

    # ===================== 3. SNACKS (4 products) =====================
    {
        "name": "CheezyBlast Baked Potato Crisps",
        "brand": "CrunchKing",
        "category": "Snacks",
        "price": 3.99,
        "unit_size": "180g",
        "ingredients_text": (
            "Dehydrated Potatoes, Palm Oil, Maltodextrin, Salt, Monosodium Glutamate (MSG), "
            "Whey Powder, Milk Solids, Yellow 6, Yellow 5, Artificial Cheese Flavor, TBHQ"
        ),
        "marketing_claims": ["Low Fat", "Kid Friendly", "100% Natural"],
        "calories": 165,
        "sugar_g": 3.0,
        "sodium_mg": 540,
        "saturated_fat_g": 4.5,
        "trans_fat_g": 0.0,
        "protein_g": 2.0,
        "fiber_g": 1.0,
    },
    {
        "name": "GoldenBite Multigrain Digestive Biscuits",
        "brand": "BakeWell",
        "category": "Snacks",
        "price": 3.59,
        "unit_size": "250g",
        "ingredients_text": (
            "Refined Wheat Flour (Maida), Palm Oil, Sugar, Partially Hydrogenated Vegetable Oil, "
            "Whole Wheat Flour (10%), Invert Sugar Syrup, Salt, Caramel Color, Artificial Flavor"
        ),
        "marketing_claims": ["Whole Grain", "Zero Trans Fat", "Heart Healthy"],
        "calories": 180,
        "sugar_g": 12.0,
        "sodium_mg": 360,
        "saturated_fat_g": 6.0,
        "trans_fat_g": 0.4,
        "protein_g": 2.5,
        "fiber_g": 1.4,
    },
    {
        "name": "OliveHerb Roasted Chickpea Puffs",
        "brand": "GreenCrunch",
        "category": "Snacks",
        "price": 4.29,
        "unit_size": "160g",
        "ingredients_text": (
            "Chickpea Flour, Brown Rice Flour, Cold-Pressed Olive Oil, "
            "Rosemary, Garlic Powder, Sea Salt"
        ),
        "marketing_claims": ["100% Natural", "High Protein"],
        "calories": 130,
        "sugar_g": 1.5,
        "sodium_mg": 145,
        "saturated_fat_g": 0.8,
        "trans_fat_g": 0.0,
        "protein_g": 9.0,
        "fiber_g": 4.5,
    },
    {
        "name": "SimpleSeed Sea Salt Popcorn",
        "brand": "PurePop",
        "category": "Snacks",
        "price": 3.49,
        "unit_size": "150g",
        "ingredients_text": (
            "Whole Grain Organic Popcorn Kernels, Extra Virgin Olive Oil, Sea Salt"
        ),
        "marketing_claims": ["Whole Grain", "100% Natural", "Heart Healthy"],
        "calories": 120,
        "sugar_g": 0.0,
        "sodium_mg": 115,
        "saturated_fat_g": 1.0,
        "trans_fat_g": 0.0,
        "protein_g": 3.0,
        "fiber_g": 4.0,
    },

    # ===================== 4. DAIRY & ALTERNATIVES (4 products) =====================
    {
        "name": "Strawberry Swirl Low-Fat Yogurt Cup",
        "brand": "CreamyJoy",
        "category": "Dairy & Alternatives",
        "price": 4.29,
        "unit_size": "400g",
        "ingredients_text": (
            "Skim Milk, Sugar, High Fructose Corn Syrup, Modified Corn Starch, "
            "Strawberry Puree (4%), Carrageenan, Red 40, Artificial Flavor, Potassium Sorbate"
        ),
        "marketing_claims": ["Low Fat", "Immunity Boost", "100% Natural"],
        "calories": 170,
        "sugar_g": 21.0,
        "sodium_mg": 110,
        "saturated_fat_g": 1.0,
        "trans_fat_g": 0.0,
        "protein_g": 5.0,
        "fiber_g": 0.0,
    },
    {
        "name": "VelvetChoco Flavored Dairy Shake",
        "brand": "MooBoost",
        "category": "Dairy & Alternatives",
        "price": 3.79,
        "unit_size": "500ml",
        "ingredients_text": (
            "Whole Milk, Sugar, Maltodextrin, Cocoa Powder, Milk Solids, Carrageenan, "
            "Sodium Phosphate, Artificial Vanilla Flavor, Sucralose"
        ),
        "marketing_claims": ["High Protein", "Kid Friendly"],
        "calories": 220,
        "sugar_g": 24.0,
        "sodium_mg": 260,
        "saturated_fat_g": 4.5,
        "trans_fat_g": 0.0,
        "protein_g": 7.0,
        "fiber_g": 1.0,
    },
    {
        "name": "Plain Unsweetened Greek Yogurt",
        "brand": "MeadowPure",
        "category": "Dairy & Alternatives",
        "price": 4.49,
        "unit_size": "400g",
        "ingredients_text": (
            "Pasteurized Low-Fat Milk, Live Active Yogurt Cultures (L. Bulgaricus, S. Thermophilus)"
        ),
        "marketing_claims": ["High Protein", "No Added Sugar", "100% Natural"],
        "calories": 110,
        "sugar_g": 4.0,
        "sodium_mg": 60,
        "saturated_fat_g": 1.5,
        "trans_fat_g": 0.0,
        "protein_g": 15.0,
        "fiber_g": 0.0,
    },
    {
        "name": "Unsweetened Organic Oat & Pea Milk",
        "brand": "PlantVital",
        "category": "Dairy & Alternatives",
        "price": 3.99,
        "unit_size": "1L",
        "ingredients_text": (
            "Filtered Water, Organic Gluten-Free Oats, Yellow Pea Protein, "
            "Calcium Carbonate, Sea Salt"
        ),
        "marketing_claims": ["No Added Sugar", "Heart Healthy", "100% Natural"],
        "calories": 80,
        "sugar_g": 0.0,
        "sodium_mg": 95,
        "saturated_fat_g": 0.3,
        "trans_fat_g": 0.0,
        "protein_g": 8.0,
        "fiber_g": 2.0,
    },

    # ===================== 5. SAUCES & SPREADS (4 products) =====================
    {
        "name": "Classic Tangy Tomato Ketchup",
        "brand": "RedTable",
        "category": "Sauces & Spreads",
        "price": 3.29,
        "unit_size": "500g",
        "ingredients_text": (
            "Tomato Concentrate, High Fructose Corn Syrup, Corn Syrup, Distilled Vinegar, "
            "Salt, Sodium Benzoate, Onion Powder, Artificial Flavor"
        ),
        "marketing_claims": ["100% Natural", "Fat Free"],
        "calories": 40,
        "sugar_g": 11.0,
        "sodium_mg": 410,
        "saturated_fat_g": 0.0,
        "trans_fat_g": 0.0,
        "protein_g": 0.5,
        "fiber_g": 0.5,
    },
    {
        "name": "Creamy Choco-Hazelnut Breakfast Spread",
        "brand": "NutriYum",
        "category": "Sauces & Spreads",
        "price": 4.99,
        "unit_size": "350g",
        "ingredients_text": (
            "Sugar, Palm Oil, Hazelnuts (11%), Skim Milk Powder, Cocoa Powder, "
            "Soy Lecithin, Artificial Vanillin Flavor"
        ),
        "marketing_claims": ["Heart Healthy", "Kid Friendly", "Zero Trans Fat"],
        "calories": 200,
        "sugar_g": 21.0,
        "sodium_mg": 35,
        "saturated_fat_g": 5.5,
        "trans_fat_g": 0.0,
        "protein_g": 2.0,
        "fiber_g": 1.0,
    },
    {
        "name": "GardenFresh No-Sugar-Added Tomato Sauce",
        "brand": "SunVine",
        "category": "Sauces & Spreads",
        "price": 3.49,
        "unit_size": "500g",
        "ingredients_text": (
            "Vine-Ripened Tomatoes, Apple Cider Vinegar, Garlic, Onion, Basil, "
            "Extra Virgin Olive Oil, Sea Salt"
        ),
        "marketing_claims": ["No Added Sugar", "100% Natural"],
        "calories": 25,
        "sugar_g": 3.0,
        "sodium_mg": 160,
        "saturated_fat_g": 0.2,
        "trans_fat_g": 0.0,
        "protein_g": 1.0,
        "fiber_g": 1.5,
    },
    {
        "name": "PureRoast Unsweetened Sunflower Seed Butter",
        "brand": "SeedCraft",
        "category": "Sauces & Spreads",
        "price": 5.29,
        "unit_size": "350g",
        "ingredients_text": "Roasted Sunflower Seeds, Pinch of Sea Salt",
        "marketing_claims": ["No Added Sugar", "100% Natural", "Heart Healthy"],
        "calories": 180,
        "sugar_g": 1.0,
        "sodium_mg": 75,
        "saturated_fat_g": 1.5,
        "trans_fat_g": 0.0,
        "protein_g": 7.0,
        "fiber_g": 3.0,
    },

    # ===================== 6. PANTRY & NOODLES (4 products) =====================
    {
        "name": "QuickMasala 2-Minute Instant Noodles",
        "brand": "ZipBowl",
        "category": "Pantry & Noodles",
        "price": 2.79,
        "unit_size": "280g",
        "ingredients_text": (
            "Refined Wheat Flour (Maida), Palm Oil, Salt, Monosodium Glutamate (MSG), "
            "Maltodextrin, Sugar, Caramel Color, Sodium Phosphate, TBHQ, Artificial Spice Flavor"
        ),
        "marketing_claims": ["Whole Grain", "Kid Friendly"],
        "calories": 380,
        "sugar_g": 4.0,
        "sodium_mg": 1120,
        "saturated_fat_g": 7.5,
        "trans_fat_g": 0.0,
        "protein_g": 6.0,
        "fiber_g": 1.5,
    },
    {
        "name": "Smoky Deli Chicken Sausage Pack",
        "brand": "QuickMeat",
        "category": "Pantry & Noodles",
        "price": 5.49,
        "unit_size": "300g",
        "ingredients_text": (
            "Mechanically Separated Chicken, Water, Salt, Corn Syrup, Sodium Nitrite, "
            "Sodium Phosphate, Monosodium Glutamate (MSG), Dextrose, Smoke Flavoring"
        ),
        "marketing_claims": ["High Protein", "Low Fat"],
        "calories": 210,
        "sugar_g": 3.0,
        "sodium_mg": 890,
        "saturated_fat_g": 5.5,
        "trans_fat_g": 0.0,
        "protein_g": 11.0,
        "fiber_g": 0.0,
    },
    {
        "name": "Millet & Brown Rice Air-Dried Noodles",
        "brand": "GreenBowl",
        "category": "Pantry & Noodles",
        "price": 3.09,
        "unit_size": "280g",
        "ingredients_text": (
            "Whole Grain Brown Rice Flour, Finger Millet Flour, Filtered Water, "
            "Turmeric, Cumin, Coriander, Sea Salt"
        ),
        "marketing_claims": ["Whole Grain", "100% Natural"],
        "calories": 240,
        "sugar_g": 1.0,
        "sodium_mg": 220,
        "saturated_fat_g": 0.5,
        "trans_fat_g": 0.0,
        "protein_g": 7.0,
        "fiber_g": 4.5,
    },
    {
        "name": "Organic Red Lentil Protein Pasta",
        "brand": "EarthPulse",
        "category": "Pantry & Noodles",
        "price": 5.19,
        "unit_size": "340g",
        "ingredients_text": "100% Organic Red Lentil Flour",
        "marketing_claims": ["High Protein", "100% Natural", "Heart Healthy"],
        "calories": 210,
        "sugar_g": 1.5,
        "sodium_mg": 10,
        "saturated_fat_g": 0.3,
        "trans_fat_g": 0.0,
        "protein_g": 14.0,
        "fiber_g": 6.0,
    },
]


DEFAULT_PROFILES = [
    {
        "name": "Ananya – Diabetes & Hypertension",
        "conditions": ["diabetes", "hypertension"],
        "allergies": [],
        "dietary_preference": "clean_label",
        "max_daily_sugar_g": 25.0,
        "max_daily_sodium_mg": 1500.0,
        "max_daily_sat_fat_g": 16.0,
        "max_additive_flags": 2,
        "is_active": 1,
    },
    {
        "name": "Rohan – Heart Health & Dairy Allergy",
        "conditions": ["heart_disease"],
        "allergies": ["dairy"],
        "dietary_preference": "vegetarian",
        "max_daily_sugar_g": 30.0,
        "max_daily_sodium_mg": 1800.0,
        "max_daily_sat_fat_g": 13.0,
        "max_additive_flags": 3,
        "is_active": 0,
    },
    {
        "name": "Family – Child-Friendly & Gluten Free",
        "conditions": ["child_friendly", "celiac"],
        "allergies": ["gluten", "peanuts"],
        "dietary_preference": "clean_label",
        "max_daily_sugar_g": 25.0,
        "max_daily_sodium_mg": 1800.0,
        "max_daily_sat_fat_g": 15.0,
        "max_additive_flags": 1,
        "is_active": 0,
    },
]
