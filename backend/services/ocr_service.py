"""
Module 3: OCR Pipeline Service for NutriShield.
1. Image Acquisition & Preprocessing (Pillow: EXIF fix, grayscale, autocontrast, sharpen, upscale).
2. Tesseract OCR extraction via pytesseract (with preprocessed base64 fallback for Tesseract.js).
3. Structured Label Parser: extracts cleaned ingredients list, nutrition facts, and marketing claims.
"""

import base64
import io
import os
import re
import shutil
import textwrap
import urllib.request
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageOps

try:
    import pytesseract
except ImportError:  # pragma: no cover
    pytesseract = None

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SAMPLE_LABELS_DIR = os.path.join(BASE_DIR, "sample_labels")

SAMPLE_LABEL_SPECS = [
    {
        "filename": "berry_drink_label.png",
        "title": "VitalBoost Berry Drink",
        "claims": ["100% Natural", "Immunity Boost", "No Added Sugar"],
        "text": (
            "INGREDIENTS: Carbonated Water, High Fructose Corn Syrup, Maltodextrin, "
            "Citric Acid, Red 40, Sodium Benzoate, Artificial Berry Flavor, "
            "Acesulfame Potassium, Ascorbic Acid."
        ),
    },
    {
        "filename": "instant_noodles_label.png",
        "title": "QuickMasala Noodles",
        "claims": ["Whole Grain", "Kid Friendly"],
        "text": (
            "INGREDIENTS: Refined Wheat Flour (Maida), Palm Oil, Salt, "
            "Monosodium Glutamate (MSG), Maltodextrin, Sugar, Caramel Color, "
            "Sodium Phosphate, TBHQ, Artificial Spice Flavor."
        ),
    },
    {
        "filename": "rolled_oats_label.png",
        "title": "PureHarvest Oats",
        "claims": ["Whole Grain", "Heart Healthy", "100% Natural"],
        "text": "INGREDIENTS: 100% Whole Grain Rolled Oats (Certified Gluten-Free).",
    },
]

DETECTABLE_LABEL_CLAIMS = [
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


def _locate_tesseract_binary():
    which_path = shutil.which("tesseract")
    if which_path:
        return which_path

    common_windows_paths = [
        r"C:\Program Files\Tesseract-OCR\tesseract.exe",
        r"C:\Program Files (x86)\Tesseract-OCR\tesseract.exe",
        os.path.expandvars(r"%LOCALAPPDATA%\Programs\Tesseract-OCR\tesseract.exe"),
    ]
    for path in common_windows_paths:
        if os.path.isfile(path):
            return path
    return None


def fetch_image_bytes_from_url(image_url, timeout=8):
    """
    Download an image from an HTTP/HTTPS URL (e.g., Amazon/Flipkart product label image)
    with a browser-like User-Agent and a 6 MB safety cap.
    """
    if not image_url or not re.match(r"^https?://", image_url, re.IGNORECASE):
        raise ValueError("Invalid image URL; must start with http:// or https://")

    req = urllib.request.Request(
        image_url,
        headers={
            "User-Agent": (
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36"
            )
        },
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        data = resp.read(6 * 1024 * 1024 + 1)
        if len(data) > 6 * 1024 * 1024:
            raise ValueError("Image exceeds 6 MB size limit.")
        return data


def preprocess_label_image(image_bytes):
    """
    Apply OCR-friendly image preprocessing with Pillow:
    EXIF orientation fix -> grayscale -> autocontrast -> upscale -> sharpen.
    Returns (processed_pil_image, png_bytes).
    """
    img = Image.open(io.BytesIO(image_bytes))
    img = ImageOps.exif_transpose(img).convert("L")
    img = ImageOps.autocontrast(img, cutoff=1)

    w, h = img.size
    if w < 1000:
        scale = 1000 / float(max(w, 1))
        img = img.resize((int(w * scale), int(h * scale)), Image.Resampling.LANCZOS)

    img = img.filter(ImageFilter.SHARPEN)

    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return img, buf.getvalue()


def parse_ocr_label_text(raw_text):
    """
    Stage 3 of Module 3 OCR Pipeline:
    Parse noisy OCR text into structured ingredients, nutrition facts, and marketing claims.
    """
    text = re.sub(r"[|¦]+", " ", raw_text or "")
    text = re.sub(r"\s+", " ", text).strip()

    # Normalize common OCR misreads of "INGREDIENTS"
    normalized = re.sub(
        r"\b(?:1ngredients|ingredlents|ingred1ents|ingredients)\b",
        "INGREDIENTS",
        text,
        flags=re.IGNORECASE,
    )

    # 1. Extract Ingredients segment
    ingredients_text = normalized
    ing_match = re.search(
        r"INGREDIENTS\s*[:\-]?\s*(.+?)(?=\b(?:NUTRITION FACTS|NUTRITIONAL INFORMATION|"
        r"ALLERGEN|CONTAINS MILK|MANUFACTURED BY|STORAGE|BEST BEFORE|SERVING SIZE)\b|$)",
        normalized,
        flags=re.IGNORECASE,
    )
    if ing_match and len(ing_match.group(1).strip()) >= 8:
        ingredients_text = ing_match.group(1).strip(" .:-")

    # 2. Extract Nutrition Facts (if present on label)
    nutrition = {}

    def _extract_num(pattern):
        m = re.search(pattern, normalized, flags=re.IGNORECASE)
        if not m:
            return None
        try:
            return float(m.group(1).replace(",", ""))
        except ValueError:
            return None

    cal = _extract_num(r"(?:calories|energy)\s*[:\-]?\s*(\d+(?:\.\d+)?)\s*(?:kcal|cal)?")
    sugar = _extract_num(r"(?:total\s+)?sugars?\s*[:\-]?\s*(\d+(?:\.\d+)?)\s*g\b")
    sodium = _extract_num(r"sodium\s*[:\-]?\s*(\d+(?:\.\d+)?)\s*mg\b")
    sat_fat = _extract_num(r"saturated\s+fat\s*[:\-]?\s*(\d+(?:\.\d+)?)\s*g\b")
    trans_fat = _extract_num(r"trans\s+fat\s*[:\-]?\s*(\d+(?:\.\d+)?)\s*g\b")
    protein = _extract_num(r"protein\s*[:\-]?\s*(\d+(?:\.\d+)?)\s*g\b")
    fiber = _extract_num(r"(?:dietary\s+)?fi(?:b|l)er\s*[:\-]?\s*(\d+(?:\.\d+)?)\s*g\b")

    if cal is not None:
        nutrition["calories"] = cal
    if sugar is not None:
        nutrition["sugar_g"] = sugar
    if sodium is not None:
        nutrition["sodium_mg"] = sodium
    if sat_fat is not None:
        nutrition["saturated_fat_g"] = sat_fat
    if trans_fat is not None:
        nutrition["trans_fat_g"] = trans_fat
    if protein is not None:
        nutrition["protein_g"] = protein
    if fiber is not None:
        nutrition["fiber_g"] = fiber

    # 3. Detect Marketing Claims in OCR text
    lower_all = normalized.lower()
    detected_claims = [c for c in DETECTABLE_LABEL_CLAIMS if c.lower() in lower_all]

    return {
        "raw_text": text,
        "ingredients_text": ingredients_text,
        "nutrition": nutrition,
        "marketing_claims": detected_claims,
    }


def extract_text_from_image_bytes(image_bytes):
    """
    Preprocess image bytes with Pillow, run pytesseract if available, and parse structured fields.
    When native Tesseract is unavailable, includes preprocessed_image_b64 so browser Tesseract.js
    receives the enhanced image directly.
    """
    img, preprocessed_png = preprocess_label_image(image_bytes)
    preprocessed_b64 = base64.b64encode(preprocessed_png).decode("ascii")

    tesseract_cmd = _locate_tesseract_binary()
    if not pytesseract or not tesseract_cmd:
        return {
            "extracted_text": "",
            "fallback_required": True,
            "engine": "tesseract.js-fallback",
            "preprocessed_image_b64": preprocessed_b64,
            "parsed": None,
            "message": (
                "Native tesseract.exe binary not found on server; "
                "using browser Tesseract.js WebAssembly OCR on preprocessed image."
            ),
        }

    pytesseract.pytesseract.tesseract_cmd = tesseract_cmd
    raw_text = pytesseract.image_to_string(img, config="--oem 3 --psm 6")
    cleaned = " ".join(raw_text.split()).strip()
    parsed = parse_ocr_label_text(cleaned)
    return {
        "extracted_text": cleaned,
        "fallback_required": False,
        "engine": "Tesseract OCR (Flask pytesseract)",
        "preprocessed_image_b64": preprocessed_b64,
        "parsed": parsed,
        "message": "Text extracted and parsed successfully via Flask pytesseract.",
    }


def ensure_sample_label_images():
    """
    Generate crisp high-contrast sample nutrition/ingredient label PNGs using Pillow
    so users can test real Tesseract OCR with a single click.
    """
    os.makedirs(SAMPLE_LABELS_DIR, exist_ok=True)

    font_title = None
    font_body = None
    for font_name in ["arialbd.ttf", "arial.ttf", "DejaVuSans-Bold.ttf", "DejaVuSans.ttf"]:
        try:
            font_title = ImageFont.truetype(font_name, 28)
            font_body = ImageFont.truetype(font_name, 22)
            break
        except OSError:
            continue
    if font_title is None:
        font_title = ImageFont.load_default()
        font_body = ImageFont.load_default()

    for spec in SAMPLE_LABEL_SPECS:
        out_path = os.path.join(SAMPLE_LABELS_DIR, spec["filename"])
        if os.path.isfile(out_path):
            continue

        img = Image.new("RGB", (820, 320), color=(255, 255, 255))
        draw = ImageDraw.Draw(img)

        draw.rectangle([16, 16, 804, 304], outline=(20, 20, 20), width=4)
        draw.line([(16, 72), (804, 72)], fill=(20, 20, 20), width=3)

        draw.text((34, 30), f"{spec['title'].upper()} - LABEL", fill=(10, 10, 10), font=font_title)

        wrapped = textwrap.wrap(spec["text"], width=54)
        y = 95
        for line in wrapped:
            draw.text((34, y), line, fill=(15, 15, 15), font=font_body)
            y += 34

        img.save(out_path, format="PNG")

    return SAMPLE_LABEL_SPECS
