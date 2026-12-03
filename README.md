# NutriShield – Context-Aware Consumer Cart Optimizer

A full-stack web application and Chrome/Edge browser extension that helps shoppers evaluate **Food (Packed Food Items)** and **Cosmetics** from **Amazon** and **Flipkart**, inspect ingredient positives and negatives via **Tesseract OCR**, manage personal health profiles, and discover cost-effective alternatives within **±15% of the original price**.

## Project Structure

```text
nutrishield/
├── backend/                  # Python Flask REST API + SQLite + Rule Engines
│   ├── app.py                # Flask entry point & REST endpoints
│   ├── database.py           # SQLite schema & auto-seeding (nutrishield.db created locally)
│   ├── requirements.txt      # Python dependencies
│   ├── data/
│   │   └── sample_products.py
│   ├── services/
│   │   ├── risk_analyzer.py       # Ingredient positives & risk flags
│   │   ├── claim_detector.py      # Misleading marketing claim detection
│   │   ├── value_analyzer.py      # Cost-effectiveness & filler detection
│   │   ├── cart_optimizer.py      # ±15% budget-constrained alternatives
│   │   ├── cumulative_tracker.py  # Cumulative nutrient & additive tracking
│   │   └── ocr_service.py         # Module 3 OCR pipeline (Pillow + pytesseract)
│   ├── static/               # Embeddable store widget & demo page
│   └── tests/
│       └── test_api.py       # Automated pytest suite
├── frontend/                 # React.js + Vite + Tailwind CSS
│   ├── public/images/        # Local product packshot images
│   ├── src/
│   │   ├── api/client.js     # Backend API client
│   │   ├── components/       # Navbar (with Login/Sign Up modal) & badges
│   │   ├── context/          # Global AppContext
│   │   ├── data/             # 100-product Amazon & Flipkart storeCatalog.js
│   │   └── pages/            # HomePage, ProfilePage, CartOptimizerPage
│   └── package.json
└── extension/                # Chrome / Microsoft Edge Manifest V3 Extension
    ├── manifest.json
    ├── background.js         # API relay & right-click context menus
    ├── content.js            # Amazon & Flipkart Add-to-Cart interceptor + sync
    ├── popup.html / popup.js / popup.css
    └── icons/
```

## Technologies Used
- **Frontend**: React 18, Vite, Tailwind CSS, React Router, Lucide Icons, Tesseract.js (WebAssembly OCR fallback)
- **Backend**: Python Flask, Flask-CORS, Pillow, pytesseract, pytest
- **Database**: SQLite (automatically initialized on startup; excluded from Git)
- **Browser Extension**: Chrome / Edge Manifest V3

## Key Features
1. **Home Catalog (100 Products)**:
   - Voice-enabled search bar (Web Speech API microphone) + text search.
   - **Food** and **Cosmetics** categories with 8 subcategories.
   - Filters for **Platform** (`Amazon`, `Flipkart`), **Price** (`Under ₹200`, `Under ₹350`, `Under ₹500`, `₹500 & Above`), and **Discount** (`10%+`, `20%+`, `30%+`, `50%+`), plus **Sort** (`Relevance`, `Price: Low to High`, `Price: High to Low`, `Rating`, `Discount`).
   - Amazon/Flipkart-style Product Detail modal with photo, star rating, price, M.R.P., discount %, ingredients, **Add to Cart**, and direct store icon link.
2. **Amazon & Flipkart Cart Sync**:
   - Products added from Amazon/Flipkart (via the extension) or from the Home page appear in **Cart** with photo, price, M.R.P., discount, delivery details, **Buy This Now**, **Positives & Negatives**, and **±15% similar & cost-effective recommendations**.
3. **Module 3 OCR Pipeline & Rule-Based Analysis**:
   - Pillow image preprocessing + Tesseract OCR (`pytesseract` + `Tesseract.js` fallback) + structured ingredient/nutrition parsing.
4. **User Health Profile Management**:
   - Rule-based personalization for Diabetes, Hypertension, Heart Health, Celiac, Lactose Intolerance, Kidney Health, allergies, and daily nutrient limits.

## Local Installation & Setup

### Prerequisites
- **Python 3.10+**
- **Node.js 18+** and **npm**
- *(Optional)* **Tesseract OCR** installed on PATH (automatically falls back to `Tesseract.js` if not installed)

### 1. Install Backend Dependencies & Run Flask Server
```powershell
cd nutrishield/backend
python -m pip install -r requirements.txt
python app.py
```
The Flask API & built UI will run at `http://127.0.0.1:5000`.

### 2. Install Frontend Dependencies & Build / Run Dev Server
```powershell
cd nutrishield/frontend
npm install
npm run build   # Builds into dist/ served by Flask
# Or for hot-reload development:
npm run dev     # Runs on http://localhost:5173
```

### 3. Load the Chrome / Edge Extension (Optional)
1. Open `chrome://extensions` (or `edge://extensions`) and enable **Developer mode**.
2. Click **Load unpacked** and select `nutrishield/extension`.

### 4. Run Backend Tests
```powershell
cd nutrishield/backend
python -m pytest -v
```
