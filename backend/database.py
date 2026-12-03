"""
SQLite database layer for NutriShield.
Stores health profiles, 24 seeded products, per-profile shopping carts, and scan history.
"""

import json
import os
import sqlite3
from contextlib import contextmanager
from data.sample_products import SAMPLE_PRODUCTS, DEFAULT_PROFILES

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DEFAULT_DB_PATH = os.path.join(BASE_DIR, "nutrishield.db")


def get_db_path():
    return os.environ.get("NUTRISHIELD_DB_PATH", DEFAULT_DB_PATH)


@contextmanager
def get_connection():
    conn = sqlite3.connect(get_db_path())
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()


def init_db():
    with get_connection() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS health_profiles (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                conditions TEXT NOT NULL DEFAULT '[]',
                allergies TEXT NOT NULL DEFAULT '[]',
                dietary_preference TEXT NOT NULL DEFAULT 'none',
                max_daily_sugar_g REAL NOT NULL DEFAULT 36.0,
                max_daily_sodium_mg REAL NOT NULL DEFAULT 2300.0,
                max_daily_sat_fat_g REAL NOT NULL DEFAULT 20.0,
                max_additive_flags INTEGER NOT NULL DEFAULT 3,
                is_active INTEGER NOT NULL DEFAULT 0,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );

            CREATE TABLE IF NOT EXISTS products (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                brand TEXT NOT NULL,
                category TEXT NOT NULL,
                price REAL NOT NULL,
                unit_size TEXT NOT NULL,
                ingredients_text TEXT NOT NULL,
                marketing_claims TEXT NOT NULL DEFAULT '[]',
                calories REAL NOT NULL DEFAULT 0,
                sugar_g REAL NOT NULL DEFAULT 0,
                sodium_mg REAL NOT NULL DEFAULT 0,
                saturated_fat_g REAL NOT NULL DEFAULT 0,
                trans_fat_g REAL NOT NULL DEFAULT 0,
                protein_g REAL NOT NULL DEFAULT 0,
                fiber_g REAL NOT NULL DEFAULT 0
            );

            CREATE TABLE IF NOT EXISTS cart_items (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                profile_id INTEGER NOT NULL,
                product_id INTEGER NOT NULL,
                quantity INTEGER NOT NULL DEFAULT 1,
                added_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                UNIQUE(profile_id, product_id),
                FOREIGN KEY (profile_id) REFERENCES health_profiles(id) ON DELETE CASCADE,
                FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS scan_history (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                profile_id INTEGER,
                product_name TEXT NOT NULL,
                ingredients_text TEXT NOT NULL,
                marketing_claims TEXT NOT NULL DEFAULT '[]',
                source TEXT NOT NULL DEFAULT 'manual',
                health_score INTEGER NOT NULL,
                risk_level TEXT NOT NULL,
                flagged_count INTEGER NOT NULL DEFAULT 0,
                misleading_claims_count INTEGER NOT NULL DEFAULT 0,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (profile_id) REFERENCES health_profiles(id) ON DELETE SET NULL
            );

            CREATE TABLE IF NOT EXISTS external_cart_items (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                profile_id INTEGER NOT NULL,
                name TEXT NOT NULL,
                brand TEXT NOT NULL DEFAULT '',
                store TEXT NOT NULL DEFAULT 'Amazon',
                category TEXT NOT NULL DEFAULT 'Food',
                subcategory TEXT NOT NULL DEFAULT '',
                price REAL NOT NULL DEFAULT 0,
                mrp REAL NOT NULL DEFAULT 0,
                discount_pct INTEGER NOT NULL DEFAULT 0,
                rating REAL NOT NULL DEFAULT 4.2,
                reviews TEXT NOT NULL DEFAULT '0',
                delivery_info TEXT NOT NULL DEFAULT 'FREE delivery · Usually ships within 24 hours',
                image_url TEXT NOT NULL DEFAULT '',
                store_url TEXT NOT NULL DEFAULT '',
                ingredients_text TEXT NOT NULL DEFAULT '',
                quantity INTEGER NOT NULL DEFAULT 1,
                added_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (profile_id) REFERENCES health_profiles(id) ON DELETE CASCADE
            );
            """
        )

        # Seed default profiles if empty
        profile_count = conn.execute("SELECT COUNT(*) FROM health_profiles").fetchone()[0]
        if profile_count == 0:
            for p in DEFAULT_PROFILES:
                conn.execute(
                    """
                    INSERT INTO health_profiles
                    (name, conditions, allergies, dietary_preference,
                     max_daily_sugar_g, max_daily_sodium_mg, max_daily_sat_fat_g,
                     max_additive_flags, is_active)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        p["name"],
                        json.dumps(p["conditions"]),
                        json.dumps(p["allergies"]),
                        p["dietary_preference"],
                        p["max_daily_sugar_g"],
                        p["max_daily_sodium_mg"],
                        p["max_daily_sat_fat_g"],
                        p["max_additive_flags"],
                        p["is_active"],
                    ),
                )

        # Seed 24 sample products if empty
        product_count = conn.execute("SELECT COUNT(*) FROM products").fetchone()[0]
        if product_count == 0:
            for prod in SAMPLE_PRODUCTS:
                conn.execute(
                    """
                    INSERT INTO products
                    (name, brand, category, price, unit_size, ingredients_text,
                     marketing_claims, calories, sugar_g, sodium_mg, saturated_fat_g,
                     trans_fat_g, protein_g, fiber_g)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        prod["name"],
                        prod["brand"],
                        prod["category"],
                        prod["price"],
                        prod["unit_size"],
                        prod["ingredients_text"],
                        json.dumps(prod["marketing_claims"]),
                        prod["calories"],
                        prod["sugar_g"],
                        prod["sodium_mg"],
                        prod["saturated_fat_g"],
                        prod["trans_fat_g"],
                        prod["protein_g"],
                        prod["fiber_g"],
                    ),
                )


def serialize_profile(row):
    if row is None:
        return None
    return {
        "id": row["id"],
        "name": row["name"],
        "conditions": json.loads(row["conditions"] or "[]"),
        "allergies": json.loads(row["allergies"] or "[]"),
        "dietary_preference": row["dietary_preference"],
        "max_daily_sugar_g": row["max_daily_sugar_g"],
        "max_daily_sodium_mg": row["max_daily_sodium_mg"],
        "max_daily_sat_fat_g": row["max_daily_sat_fat_g"],
        "max_additive_flags": row["max_additive_flags"],
        "is_active": bool(row["is_active"]),
        "created_at": row["created_at"],
    }


def serialize_product(row):
    if row is None:
        return None
    return {
        "id": row["id"],
        "name": row["name"],
        "brand": row["brand"],
        "category": row["category"],
        "price": row["price"],
        "unit_size": row["unit_size"],
        "ingredients_text": row["ingredients_text"],
        "marketing_claims": json.loads(row["marketing_claims"] or "[]"),
        "calories": row["calories"],
        "sugar_g": row["sugar_g"],
        "sodium_mg": row["sodium_mg"],
        "saturated_fat_g": row["saturated_fat_g"],
        "trans_fat_g": row["trans_fat_g"],
        "protein_g": row["protein_g"],
        "fiber_g": row["fiber_g"],
    }


def get_active_or_specified_profile(conn, profile_id=None):
    if profile_id:
        row = conn.execute(
            "SELECT * FROM health_profiles WHERE id = ?", (profile_id,)
        ).fetchone()
        if row:
            return serialize_profile(row)

    row = conn.execute(
        "SELECT * FROM health_profiles WHERE is_active = 1 LIMIT 1"
    ).fetchone()
    if row:
        return serialize_profile(row)

    row = conn.execute("SELECT * FROM health_profiles ORDER BY id ASC LIMIT 1").fetchone()
    return serialize_profile(row)
