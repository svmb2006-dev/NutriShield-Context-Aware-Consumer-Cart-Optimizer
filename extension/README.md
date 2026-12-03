# NutriShield – Buyhatke-Style E-Commerce Extension (Chrome & Edge MV3)

A shopping assistant extension (like Buyhatke / Honey) for **Flipkart, Amazon (`amazon.in` / `amazon.com`), BigBasket, Blinkit, Zepto, Swiggy Instamart, Walmart, and Instacart**.

Whenever you browse or click **"Add to Cart"** / **"Buy Now"** on any food or grocery product, NutriShield automatically analyzes the product based on its ingredients and tells you:
1. **Is it Healthy?** (Health Score 0–100, flagged toxic/risky ingredients like palm oil, HFCS, artificial dyes, MSG, sodium nitrites, trans fats, and allergens).
2. **Is it Cost-Effective?** (Calculates nutrient density vs price: detects whether you are paying an overpriced branded markup for cheap filler ingredients vs wholesome nutrition).
3. **Healthier & Cheaper Alternative Swaps (±15% rule)**: Recommends cleaner alternatives within your budget window that you can 1-click swap into your cart!

---

## 🚀 How to Install in Chrome or Edge (3 Steps)

1. Make sure the NutriShield backend is running (`http://127.0.0.1:5000` is already running).
2. Open your browser's extensions manager:
   - Chrome: go to `chrome://extensions`
   - Edge: go to `edge://extensions`
   - Toggle **Developer mode** ON (top-right corner).
3. Click **"Load unpacked"** and select this folder:
   ```
   C:\Users\BHAVANA J\OneDrive\Desktop\New folder\nutrishield\extension
   ```

---

## ⚡ How It Works on Flipkart, Amazon & Other Stores

### 1. In-Page Smart Price Badge
When you open any product page on Amazon or Flipkart, NutriShield automatically scans the ingredients and displays an inline badge near the price and Add to Cart area:
> `🛡️ NutriShield: 🟢 85/100 Healthy · 💰 Cost-Effective` or
> `🛡️ NutriShield: 🔴 38/100 Unhealthy · ⚠️ Overpriced · Better Swap Available →`

### 2. Automatic "Add to Cart" Interceptor Alert (Buyhatke Style)
When you click **"Add to Cart"** or **"BUY NOW"** on Flipkart or Amazon:
- An animated **"🛒 NutriShield Cart Check"** modal immediately slides in:
  - **Health Analysis**: Shows health score and calls out flagged risky ingredients.
  - **Cost-Effectiveness**: Tells you if the product is good value or overpriced for cheap sugar/palm fillers.
  - **Smart Alternative Swap**: Shows a cleaner same-category alternative within ±15% budget with a 1-click **"Swap with Healthier Alternative"** button!

### 3. Floating Edge Tab & Toolbar Popup
- Click the floating **🛡️ NutriShield** tab on the right edge of any shopping page or the toolbar icon to view the full ingredient breakdown, deceptive marketing claims, and profile switcher.

---

## 🧪 Quick Test Page (No Amazon/Flipkart needed!)
You can test the exact Buyhatke Add-to-Cart interceptor right now by opening:
**http://127.0.0.1:5000/widget-demo**
1. Select any product (e.g. *VitalBoost Berry Drink* or *QuickMasala Noodles*).
2. Click the orange **"ADD TO CART"** button.
3. Watch the NutriShield Cart Check modal pop up instantly!
