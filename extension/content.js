/**
 * NutriShield – Buyhatke-Style E-Commerce Assistant for Amazon, Flipkart & Grocery Apps
 *
 * Core Features:
 * 1. Automatic Product Detection on page load.
 * 2. In-Page Smart Badge injected next to the Price / Add to Cart button.
 * 3. Add-to-Cart Interceptor: When user clicks "Add to Cart" on Amazon or Flipkart,
 *    an animated Buyhatke-style alert pops up assessing:
 *    - Is it Healthy? (Health score, flagged toxic/risky ingredients, deceptive claims)
 *    - Is it Cost-Effective? (Value score, cheap filler detection, price justification)
 *    - Healthier & Cheaper Alternative Swaps within ±15% budget!
 * 4. Slide-out Buyhatke comparison drawer on right edge.
 */

(function () {
  if (window.__NUTRISHIELD_BUYHATKE_INJECTED__) return;
  window.__NUTRISHIELD_BUYHATKE_INJECTED__ = true;

  // Cached scan result for current page
  let currentPageScan = null;
  let isScanning = false;
  let activeProfileId = null;

  function sendApi(path, method = 'GET', body) {
    return new Promise((resolve, reject) => {
      chrome.runtime.sendMessage(
        { type: 'NUTRISHIELD_API_REQUEST', path, method, body },
        (response) => {
          if (chrome.runtime.lastError) {
            return reject(new Error(chrome.runtime.lastError.message));
          }
          if (!response || !response.ok) {
            return reject(new Error(response?.error || 'Request failed'));
          }
          resolve(response);
        }
      );
    });
  }

  function detectSite() {
    const h = window.location.hostname.toLowerCase();
    if (h.includes('amazon.')) return 'Amazon';
    if (h.includes('flipkart.')) return 'Flipkart';
    if (h.includes('bigbasket.')) return 'BigBasket';
    if (h.includes('blinkit.')) return 'Blinkit';
    if (h.includes('zepto')) return 'Zepto';
    if (h.includes('swiggy.')) return 'Swiggy';
    if (h.includes('walmart.')) return 'Walmart';
    if (h.includes('instacart.')) return 'Instacart';
    return 'Store';
  }

  function isProductPage() {
    const url = window.location.href.toLowerCase();
    const site = detectSite();
    if (site === 'Amazon' && (url.includes('/dp/') || url.includes('/gp/product/'))) return true;
    if (site === 'Flipkart' && (url.includes('/p/') || url.includes('pid='))) return true;
    if (document.querySelector('#add-to-cart-button') || document.querySelector('button._2KpZ6l._2U9uOA')) return true;
    if (document.querySelector('[data-nutrishield-ingredients]')) return true;
    return Boolean(document.querySelector('h1') && (document.body.innerText || '').match(/ingredients?\b/i));
  }

  function scrapeProductFromPage() {
    const site = detectSite();
    let productName = '';
    let ingredientsText = '';
    let price = null;
    let currency = 'USD';

    // 1. Amazon Specific Selectors
    if (site === 'Amazon') {
      const titleEl = document.querySelector('#productTitle') || document.querySelector('h1');
      productName = (titleEl?.textContent || '').trim();

      const priceWhole = document.querySelector('.a-price .a-price-whole');
      const priceSymbol = document.querySelector('.a-price .a-price-symbol');
      if (priceWhole) {
        const cleaned = priceWhole.textContent.replace(/[^\d.]/g, '');
        if (cleaned) price = parseFloat(cleaned);
        if (priceSymbol && priceSymbol.textContent.includes('₹')) currency = 'INR';
      }

      const candidateBlocks = [
        document.querySelector('#important-information'),
        document.querySelector('#productDetails_detailBullets_sections1'),
        document.querySelector('#detailBullets_feature_div'),
        document.querySelector('#feature-bullets'),
        document.querySelector('#aplus'),
      ].filter(Boolean);

      for (const block of candidateBlocks) {
        const txt = block.innerText || '';
        const match = txt.match(/ingredients?\s*[:\-]?\s*([^\n]{15,700})/i);
        if (match && match[1]) {
          ingredientsText = match[1].trim();
          break;
        }
      }
    }
    // 2. Flipkart Specific Selectors
    else if (site === 'Flipkart') {
      const titleEl =
        document.querySelector('span.VU-ZEz') ||
        document.querySelector('h1.yhB1nd') ||
        document.querySelector('.B_NuCI') ||
        document.querySelector('h1');
      productName = (titleEl?.textContent || '').trim();

      const priceEl =
        document.querySelector('.Nx9bqj.CxhGGd') ||
        document.querySelector('.Nx9bqj') ||
        document.querySelector('._30jeq3');
      if (priceEl) {
        const raw = priceEl.textContent || '';
        if (raw.includes('₹')) currency = 'INR';
        const num = raw.replace(/[^\d.]/g, '');
        if (num) price = parseFloat(num);
      }

      const rows = Array.from(document.querySelectorAll('tr, .WJdYP6, li'));
      for (const row of rows) {
        const txt = (row.innerText || '').trim();
        if (/^ingredients?\b/i.test(txt)) {
          ingredientsText = txt.replace(/^ingredients?\s*[:\-]?\s*/i, '').trim();
          if (ingredientsText.length > 10) break;
        }
      }
    }

    // 3. Universal Fallback
    if (!productName) {
      productName = (document.querySelector('h1')?.textContent || document.title || 'Grocery Product').trim();
    }

    const explicitEl = document.querySelector('[data-nutrishield-ingredients]');
    if (!ingredientsText && explicitEl) {
      ingredientsText = explicitEl.textContent.trim();
    }

    const fullBodyText = (document.body.innerText || '').slice(0, 8000);
    if (!ingredientsText) {
      const genericMatch = fullBodyText.match(/ingredients?\s*[:\-]\s*([^\n\r]{15,700})/i);
      if (genericMatch) ingredientsText = genericMatch[1].trim();
    }

    if (price === null) {
      const inrMatch = fullBodyText.match(/₹\s?([\d,]+(?:\.\d{1,2})?)/);
      const usdMatch = fullBodyText.match(/\$\s?([\d,]+(?:\.\d{1,2})?)/);
      if (inrMatch) {
        price = parseFloat(inrMatch[1].replace(/,/g, ''));
        currency = 'INR';
      } else if (usdMatch) {
        price = parseFloat(usdMatch[1].replace(/,/g, ''));
        currency = 'USD';
      }
    }

    // Scrape MRP, Rating, Reviews, Delivery Info & Image URL for Amazon / Flipkart
    let mrp = price;
    let rating = 4.3;
    let reviews = '1,200';
    let deliveryInfo = 'FREE delivery · Usually ships within 24 hours';
    let imageUrl = '';

    if (site === 'Amazon') {
      const mrpEl = document.querySelector('.a-price.a-text-price .a-offscreen');
      if (mrpEl) {
        const mNum = mrpEl.textContent.replace(/[^\d.]/g, '');
        if (mNum) mrp = parseFloat(mNum);
      }
      const ratEl = document.querySelector('#acrPopover .a-icon-alt');
      if (ratEl) {
        const rm = ratEl.textContent.match(/([0-9]\.[0-9])/);
        if (rm) rating = parseFloat(rm[1]);
      }
      const revEl = document.querySelector('#acrCustomerReviewText');
      if (revEl) reviews = revEl.textContent.replace(/[^\d,]/g, '') || reviews;
      const delEl = document.querySelector('#mir-layout-DELIVERY_BLOCK, #deliveryBlockMessage');
      if (delEl && delEl.innerText.trim()) {
        deliveryInfo = delEl.innerText.replace(/\s+/g, ' ').trim().slice(0, 120);
      }
      const imgEl = document.querySelector('#landingImage, #imgTagWrapperId img');
      if (imgEl) imageUrl = imgEl.currentSrc || imgEl.src || '';
    } else if (site === 'Flipkart') {
      const mrpEl = document.querySelector('.yRaY8j, ._3I9_wc');
      if (mrpEl) {
        const mNum = mrpEl.textContent.replace(/[^\d.]/g, '');
        if (mNum) mrp = parseFloat(mNum);
      }
      const ratEl = document.querySelector('.XQDdHH, ._3LWZlK');
      if (ratEl) {
        const rm = ratEl.textContent.match(/([0-9]\.[0-9])/);
        if (rm) rating = parseFloat(rm[1]);
      }
      const revEl = document.querySelector('.Wphh3N, ._2_R_DZ');
      if (revEl) {
        const rvm = revEl.textContent.match(/([\d,]+)\s*Ratings/i);
        if (rvm) reviews = rvm[1];
      }
      const delEl = document.querySelector('.hVvn3M, ._2Tpdn3, .Y8v72M');
      if (delEl && delEl.innerText.trim()) {
        deliveryInfo = delEl.innerText.replace(/\s+/g, ' ').trim().slice(0, 120);
      }
      const imgEl = document.querySelector('img.DByuf4, img._396cs4, img._0DkuPH');
      if (imgEl) imageUrl = imgEl.currentSrc || imgEl.src || '';
    } else {
      const imgEl = document.querySelector('main img, img');
      if (imgEl) imageUrl = imgEl.currentSrc || imgEl.src || '';
    }

    const discountPct = mrp && price && mrp > price ? Math.round(((mrp - price) / mrp) * 100) : 0;

    return {
      site,
      product_name: productName.slice(0, 140),
      ingredients_text: ingredientsText,
      page_text: fullBodyText.slice(0, 4000),
      price,
      mrp,
      discount_pct: discountPct,
      rating,
      reviews,
      delivery_info: deliveryInfo,
      image_url: imageUrl,
      currency,
      url: window.location.href,
    };
  }

  // -------------------- SHADOW DOM HOST --------------------
  const host = document.createElement('div');
  host.id = 'nutrishield-buyhatke-root';
  host.style.cssText = 'position:fixed;bottom:20px;right:20px;z-index:2147483647;pointer-events:none;';
  document.body.appendChild(host);

  const shadow = host.attachShadow({ mode: 'open' });
  shadow.innerHTML = `
    <style>
      * { box-sizing: border-box; font-family: Inter, system-ui, -apple-system, Segoe UI, Roboto, sans-serif; pointer-events: auto; }

      /* Floating Buyhatke Edge Tab */
      .ns-edge-tab {
        position: fixed; right: 0; top: 40%; transform: translateY(-50%);
        background: linear-gradient(135deg, #15803d, #16a34a); color: #fff;
        padding: 10px 14px 10px 10px; border-radius: 12px 0 0 12px;
        box-shadow: -4px 6px 20px rgba(0, 0, 0, 0.25);
        cursor: pointer; display: flex; align-items: center; gap: 8px;
        font-size: 13px; font-weight: 800; z-index: 2147483646;
        transition: transform 0.2s ease, background 0.2s ease;
      }
      .ns-edge-tab:hover { transform: translateY(-50%) translateX(-4px); background: #166534; }
      .ns-score-pill {
        background: rgba(255,255,255,0.22); padding: 2px 7px; border-radius: 999px;
        font-size: 11px; font-weight: 800;
      }

      /* Animated Add-to-Cart Interceptor Modal (Buyhatke Style) */
      .ns-cart-modal {
        position: fixed; bottom: 30px; right: 30px; width: 420px; max-width: calc(100vw - 40px);
        background: #ffffff; border: 2px solid #86efac; border-radius: 20px;
        box-shadow: 0 25px 60px rgba(15, 23, 42, 0.35); overflow: hidden;
        z-index: 2147483647; display: none; flex-direction: column;
        animation: nsSlideUp 0.35s cubic-bezier(0.16, 1, 0.3, 1) forwards;
      }
      .ns-cart-modal.open { display: flex; }
      @keyframes nsSlideUp {
        from { opacity: 0; transform: translateY(30px) scale(0.97); }
        to { opacity: 1; transform: translateY(0) scale(1); }
      }

      .ns-modal-header {
        background: linear-gradient(135deg, #15803d, #16a34a); color: #ffffff;
        padding: 14px 18px; display: flex; align-items: center; justify-content: space-between;
      }
      .ns-modal-header h4 { margin: 0; font-size: 14.5px; font-weight: 800; display: flex; align-items: center; gap: 6px; }
      .ns-modal-header small { display: block; font-size: 11px; color: #dcfce7; margin-top: 2px; }
      .ns-close-btn {
        background: rgba(255,255,255,0.2); border: none; color: #fff;
        width: 26px; height: 26px; border-radius: 50%; cursor: pointer; font-size: 16px;
        display: flex; align-items: center; justify-content: center;
      }
      .ns-close-btn:hover { background: rgba(255,255,255,0.35); }

      .ns-modal-body { padding: 16px 18px; display: flex; flex-direction: column; gap: 12px; max-height: 70vh; overflow-y: auto; }
      .ns-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; }

      .ns-verdict-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
      .ns-vcard {
        border-radius: 12px; padding: 10px 12px; border: 1px solid #e2e8f0; background: #f8fafc;
      }
      .ns-vcard-title { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px; color: #64748b; }
      .ns-vcard-status { font-size: 13.5px; font-weight: 800; margin-top: 3px; display: flex; align-items: center; gap: 5px; }

      .ns-pill-safe { color: #15803d; }
      .ns-pill-caution { color: #b45309; }
      .ns-pill-high { color: #b91c1c; }

      .ns-callout {
        background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px;
        padding: 10px 12px; font-size: 12px; color: #334155; line-height: 1.45;
      }
      .ns-callout strong { color: #0f172a; }

      .ns-alt-box {
        background: linear-gradient(135deg, #f0fdf4, #ecfdf5);
        border: 1.5px dashed #22c55e; border-radius: 14px; padding: 12px 14px;
      }
      .ns-alt-hdr { font-size: 11.5px; font-weight: 800; color: #166534; text-transform: uppercase; }
      .ns-alt-title { font-size: 13px; font-weight: 700; color: #0f172a; margin: 4px 0 2px; }
      .ns-alt-meta { font-size: 11.5px; color: #15803d; font-weight: 600; }

      .ns-btn-swap {
        width: 100%; background: #16a34a; color: #ffffff; border: none; border-radius: 10px;
        padding: 10px 14px; font-size: 13px; font-weight: 800; cursor: pointer;
        display: flex; align-items: center; justify-content: center; gap: 6px;
        box-shadow: 0 4px 12px rgba(22, 163, 74, 0.25);
      }
      .ns-btn-swap:hover { background: #15803d; }

      .ns-btn-outline {
        width: 100%; background: #ffffff; color: #334155; border: 1px solid #cbd5e1;
        border-radius: 10px; padding: 8px 12px; font-size: 12px; font-weight: 700; cursor: pointer;
      }
      .ns-btn-outline:hover { background: #f8fafc; }

      /* Full Slide-Out Comparison Drawer */
      .ns-drawer {
        position: fixed; top: 0; right: 0; width: 440px; max-width: 95vw; height: 100vh;
        background: #ffffff; box-shadow: -10px 0 40px rgba(0, 0, 0, 0.25);
        z-index: 2147483647; display: flex; flex-direction: column;
        transform: translateX(100%); transition: transform 0.3s cubic-bezier(0.16, 1, 0.3, 1);
      }
      .ns-drawer.open { transform: translateX(0); }
      .ns-drawer-hdr {
        background: linear-gradient(135deg, #15803d, #16a34a); color: #fff;
        padding: 16px 20px; display: flex; align-items: center; justify-content: space-between;
      }
      .ns-drawer-body { padding: 18px 20px; overflow-y: auto; display: flex; flex-direction: column; gap: 14px; }
      select {
        width: 100%; border: 1px solid #cbd5e1; border-radius: 10px;
        padding: 8px 10px; font-size: 12.5px; color: #0f172a; background: #fff;
      }
    </style>

    <!-- Buyhatke-Style Floating Edge Tab -->
    <div class="ns-edge-tab" id="edgeTab" title="Open NutriShield Assistant">
      <span>🛡️ NutriShield</span>
      <span class="ns-score-pill" id="edgeScore">Scan</span>
    </div>

    <!-- Buyhatke-Style Add-To-Cart Interceptor Modal -->
    <div class="ns-cart-modal" id="cartModal">
      <div class="ns-modal-header">
        <div>
          <h4>🛒 NutriShield Cart Check</h4>
          <small id="modalSub">Checking ingredients on ${detectSite()}...</small>
        </div>
        <button class="ns-close-btn" id="closeModal">&times;</button>
      </div>
      <div class="ns-modal-body" id="modalBody">
        <div style="font-size:12.5px;color:#64748b;text-align:center;padding:12px 0;">
          Analyzing product ingredients &amp; cost-effectiveness...
        </div>
      </div>
    </div>

    <!-- Full Side-Out Comparison Drawer -->
    <div class="ns-drawer" id="drawer">
      <div class="ns-drawer-hdr">
        <div>
          <h3 style="margin:0;font-size:16px;font-weight:800;">NutriShield on ${detectSite()}</h3>
          <small style="color:#dcfce7;">Health &amp; Cost-Effectiveness Assistant</small>
        </div>
        <button class="ns-close-btn" id="closeDrawer">&times;</button>
      </div>
      <div class="ns-drawer-body">
        <div>
          <label style="display:block;font-size:11px;font-weight:700;color:#334155;margin-bottom:4px;">Active Health Profile</label>
          <select id="profileSel"></select>
        </div>
        <button class="ns-btn-swap" id="manualScanBtn">Re-Scan This Page</button>
        <button class="ns-btn-outline" id="ocrGalleryBtn">📷 Scan Product Label Image (OCR)</button>
        <div id="drawerOutput"></div>
        <div class="ns-row" style="border-top:1px solid #e2e8f0;padding-top:12px;">
          <span style="font-size:11.5px;color:#64748b;" id="drawerCartInfo">Cart syncing...</span>
          <a href="http://127.0.0.1:5000/cart" target="_blank" style="color:#15803d;font-size:12px;font-weight:800;text-decoration:none;">Open App &rarr;</a>
        </div>
      </div>
    </div>
  `;

  const edgeTab = shadow.getElementById('edgeTab');
  const edgeScore = shadow.getElementById('edgeScore');
  const cartModal = shadow.getElementById('cartModal');
  const closeModal = shadow.getElementById('closeModal');
  const modalSub = shadow.getElementById('modalSub');
  const modalBody = shadow.getElementById('modalBody');
  const drawer = shadow.getElementById('drawer');
  const closeDrawer = shadow.getElementById('closeDrawer');
  const profileSel = shadow.getElementById('profileSel');
  const manualScanBtn = shadow.getElementById('manualScanBtn');
  const ocrGalleryBtn = shadow.getElementById('ocrGalleryBtn');
  const drawerOutput = shadow.getElementById('drawerOutput');
  const drawerCartInfo = shadow.getElementById('drawerCartInfo');

  async function loadProfiles() {
    try {
      const { data } = await sendApi('/api/profiles');
      const profiles = data.profiles || [];
      profileSel.innerHTML = '';
      profiles.forEach((p) => {
        const opt = document.createElement('option');
        opt.value = p.id;
        opt.textContent = p.name;
        if (p.is_active) {
          opt.selected = true;
          activeProfileId = p.id;
        }
        profileSel.appendChild(opt);
      });
      if (!activeProfileId && profiles[0]) activeProfileId = profiles[0].id;
      refreshDrawerCart();
    } catch (e) {
      // ignore
    }
  }

  async function refreshDrawerCart() {
    if (!activeProfileId) return;
    try {
      const { data } = await sendApi(`/api/cart?profile_id=${activeProfileId}`);
      drawerCartInfo.textContent = `Cart: ${data.item_count} items · Score ${data.average_health_score}/100`;
    } catch {
      drawerCartInfo.textContent = 'Backend live on port 5000';
    }
  }

  async function runQuickScan(forced = false) {
    if (currentPageScan && !forced) return currentPageScan;
    if (isScanning) return null;
    isScanning = true;

    try {
      const scraped = scrapeProductFromPage();
      const { data } = await sendApi('/api/extension/quick-scan', 'POST', {
        ...scraped,
        profile_id: activeProfileId,
        source: `extension-${scraped.site.toLowerCase()}`,
      });
      currentPageScan = data;

      // Update edge tab pill
      const hs = data.analysis.health_score;
      edgeScore.textContent = `${hs}/100`;
      edgeScore.style.background = hs >= 70 ? '#15803d' : hs >= 50 ? '#b45309' : '#b91c1c';

      injectInlineBuyhatkeBadge(data);
      renderDrawerOutput(data);
      return data;
    } catch (err) {
      console.warn('NutriShield quick-scan failed:', err);
      return null;
    } finally {
      isScanning = false;
    }
  }

  // -------------------- IN-PAGE BUYHATKE BADGE --------------------
  function injectInlineBuyhatkeBadge(scanData) {
    if (document.getElementById('nutrishield-inline-badge')) return;

    // Target Amazon price/Add to Cart area or Flipkart price container
    const targetAnchor =
      document.querySelector('#corePrice_feature_div') ||
      document.querySelector('#apex_desktop') ||
      document.querySelector('#price') ||
      document.querySelector('.Nx9bqj.CxhGGd') ||
      document.querySelector('._30jeq3') ||
      document.querySelector('#productTitle') ||
      document.querySelector('h1');

    if (!targetAnchor) return;

    const badge = document.createElement('div');
    badge.id = 'nutrishield-inline-badge';
    badge.style.cssText =
      'margin:10px 0;padding:8px 12px;background:#f0fdf4;border:1.5px solid #86efac;border-radius:10px;font-family:Inter,system-ui,sans-serif;font-size:12.5px;color:#166534;display:inline-flex;align-items:center;gap:8px;cursor:pointer;box-shadow:0 2px 6px rgba(0,0,0,0.05);';

    const h = scanData.analysis;
    const v = scanData.cost_effectiveness;
    const isGood = h.risk_level === 'Safe' && v.is_cost_effective;

    badge.innerHTML = `
      <strong style="display:flex;align-items:center;gap:4px;">
        🛡️ NutriShield: <span style="color:${h.risk_level === 'Safe' ? '#15803d' : h.risk_level === 'Caution' ? '#b45309' : '#b91c1c'}">${h.risk_level} (${h.health_score}/100)</span>
      </strong>
      <span>·</span>
      <span style="font-weight:700;color:${v.is_cost_effective ? '#15803d' : '#b91c1c'}">${v.cost_effectiveness_verdict}</span>
      <span style="margin-left:4px;text-decoration:underline;font-size:11.5px;font-weight:700;">View Swap &rarr;</span>
    `;

    badge.addEventListener('click', () => {
      drawer.classList.add('open');
      loadProfiles();
    });

    targetAnchor.parentNode.insertBefore(badge, targetAnchor.nextSibling);
  }

  // -------------------- ADD-TO-CART INTERCEPTOR MODAL --------------------
  function showCartInterceptorModal(scanData) {
    if (!scanData) return;
    const a = scanData.analysis;
    const v = scanData.cost_effectiveness;
    const alts = scanData.alternatives || [];
    const bestAlt = alts[0];

    modalSub.textContent = `${scanData.product_name.slice(0, 40)}... (${v.price_display})`;

    const flagsStr = a.flagged_ingredients.length
      ? a.flagged_ingredients
          .slice(0, 3)
          .map((f) => `<span style="background:#fee2e2;color:#991b1b;padding:2px 6px;border-radius:6px;font-size:11px;font-weight:700;">${f.ingredient}</span>`)
          .join(' ')
      : '<span style="color:#15803d;font-weight:600;">Clean ingredients!</span>';

    modalBody.innerHTML = `
      <!-- Verdict Row: Healthy? & Cost-Effective? -->
      <div class="ns-verdict-grid">
        <div class="ns-vcard">
          <div class="ns-vcard-title">Health Analysis</div>
          <div class="ns-vcard-status ${a.risk_level === 'Safe' ? 'ns-pill-safe' : a.risk_level === 'Caution' ? 'ns-pill-caution' : 'ns-pill-high'}">
            ${a.risk_level === 'Safe' ? '✅ Healthy' : a.risk_level === 'Caution' ? '⚠️ Caution' : '❌ Unhealthy'}
            <span style="font-size:11px;font-weight:700;opacity:0.85;">(${a.health_score}/100)</span>
          </div>
        </div>

        <div class="ns-vcard">
          <div class="ns-vcard-title">Cost-Effectiveness</div>
          <div class="ns-vcard-status ${v.is_cost_effective ? 'ns-pill-safe' : 'ns-pill-high'}">
            ${v.is_cost_effective ? '💰 Cost-Effective' : '⚠️ Overpriced'}
            <span style="font-size:11px;font-weight:700;opacity:0.85;">(${v.value_score} pts)</span>
          </div>
        </div>
      </div>

      <!-- Ingredient Risk Breakdown -->
      <div class="ns-callout">
        <div style="font-size:11px;font-weight:800;text-transform:uppercase;color:#475569;margin-bottom:4px;">Flagged Ingredients</div>
        <div style="display:flex;flex-wrap:wrap;gap:4px;margin-bottom:6px;">${flagsStr}</div>
        <div>${v.cost_explanation}</div>
      </div>

      <!-- Healthier & Cheaper Alternative Swap (±15% rule) -->
      ${
        bestAlt
          ? `
          <div class="ns-alt-box">
            <div class="ns-alt-hdr">💡 Buyhatke Smart Swap (Within ±15% Budget)</div>
            <div class="ns-alt-title">${bestAlt.name}</div>
            <div class="ns-alt-meta">
              Score: ${bestAlt.health_score}/100 (+${bestAlt.score_improvement} pts cleaner!) · ${bestAlt.price_display}
            </div>
            <button class="ns-btn-swap" id="modalSwapBtn" style="margin-top:8px;" data-alt-id="${bestAlt.id}">
              <span>⇄</span> Swap With Healthy Alternative
            </button>
          </div>
        `
          : ''
      }

      <div class="ns-row" style="gap:8px;margin-top:4px;">
        <button class="ns-btn-outline" id="modalViewMoreBtn">Inspect Full Ingredients</button>
        <button class="ns-btn-outline" id="modalDismissBtn" style="color:#64748b;">Continue Adding</button>
      </div>
    `;

    cartModal.classList.add('open');

    const swapBtn = shadow.getElementById('modalSwapBtn');
    if (swapBtn && bestAlt) {
      swapBtn.onclick = async () => {
        swapBtn.textContent = 'Adding Alternative to Cart...';
        await sendApi('/api/cart', 'POST', {
          product_id: bestAlt.id,
          quantity: 1,
          profile_id: activeProfileId,
        });
        swapBtn.textContent = 'Swapped into NutriShield Cart ✓';
        swapBtn.disabled = true;
        refreshDrawerCart();
        setTimeout(() => cartModal.classList.remove('open'), 1600);
      };
    }

    shadow.getElementById('modalViewMoreBtn').onclick = () => {
      cartModal.classList.remove('open');
      drawer.classList.add('open');
      loadProfiles();
    };

    shadow.getElementById('modalDismissBtn').onclick = () => {
      cartModal.classList.remove('open');
    };
  }

  // -------------------- DRAWER RENDERING --------------------
  function renderDrawerOutput(data) {
    const a = data.analysis;
    const v = data.cost_effectiveness;
    const alts = data.alternatives || [];

    const flagsHtml = a.flagged_ingredients.length
      ? a.flagged_ingredients
          .map(
            (f) => `
            <div style="background:#fff;border:1px solid #e2e8f0;border-radius:10px;padding:8px 10px;margin-top:6px;font-size:11.5px;">
              <div class="ns-row">
                <strong>${f.ingredient}</strong>
                <span style="font-weight:700;font-size:11px;color:${f.severity === 'High' || f.severity === 'Critical' ? '#be123c' : '#b45309'};">${f.severity}</span>
              </div>
              <div style="margin-top:3px;color:#475569;">${f.explanation}</div>
            </div>`
          )
          .join('')
      : '<div style="background:#f0fdf4;color:#166534;padding:8px;border-radius:8px;font-size:12px;">No risky ingredients detected!</div>';

    const altsHtml = alts.length
      ? alts
          .map(
            (alt) => `
            <div style="background:#f0fdf4;border:1px solid #86efac;border-radius:10px;padding:9px;margin-top:6px;">
              <div class="ns-row">
                <strong style="font-size:12.5px;">${alt.name}</strong>
                <span style="background:#dcfce7;color:#15803d;padding:2px 7px;border-radius:999px;font-size:11px;font-weight:800;">${alt.health_score}/100</span>
              </div>
              <div class="ns-row" style="margin-top:5px;">
                <span style="font-size:11.5px;color:#166534;font-weight:600;">${alt.price_display} (+${alt.score_improvement} pts)</span>
                <button class="ns-btn-swap" data-drawer-alt="${alt.id}" style="width:auto;padding:5px 10px;font-size:11px;">+ Add Alternative</button>
              </div>
            </div>`
          )
          .join('')
      : '<div style="font-size:12px;color:#64748b;">No catalog alternatives within ±15% budget needed.</div>';

    drawerOutput.innerHTML = `
      <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:14px;padding:12px;">
        <div class="ns-row">
          <strong style="font-size:13.5px;">${data.product_name}</strong>
          <span style="font-weight:800;font-size:12px;padding:2px 8px;border-radius:999px;background:#f1f5f9;">${v.price_display}</span>
        </div>
        <p style="font-size:12px;color:#475569;margin:6px 0 10px;">${v.bottom_line}</p>

        <!-- Two Verdict Boxes -->
        <div class="ns-verdict-grid">
          <div class="ns-vcard">
            <div class="ns-vcard-title">Health Score</div>
            <div class="ns-vcard-status ${a.risk_level === 'Safe' ? 'ns-pill-safe' : a.risk_level === 'Caution' ? 'ns-pill-caution' : 'ns-pill-high'}">
              ${a.risk_level} (${a.health_score}/100)
            </div>
          </div>
          <div class="ns-vcard">
            <div class="ns-vcard-title">Cost Value</div>
            <div class="ns-vcard-status ${v.is_cost_effective ? 'ns-pill-safe' : 'ns-pill-high'}">
              ${v.cost_effectiveness_verdict}
            </div>
          </div>
        </div>

        <div style="margin-top:10px;font-size:12px;color:#334155;background:#fff;border:1px solid #e2e8f0;border-radius:10px;padding:8px 10px;">
          ${v.cost_explanation}
        </div>
      </div>

      <div>
        <label style="display:block;font-size:11px;font-weight:800;text-transform:uppercase;color:#334155;">Flagged Ingredients (${a.flagged_count})</label>
        ${flagsHtml}
      </div>

      <div>
        <label style="display:block;font-size:11px;font-weight:800;text-transform:uppercase;color:#166534;">Affordable Alternatives (±15% Budget)</label>
        ${altsHtml}
      </div>
    `;

    drawerOutput.querySelectorAll('[data-drawer-alt]').forEach((btn) => {
      btn.onclick = async () => {
        const id = Number(btn.getAttribute('data-drawer-alt'));
        btn.textContent = 'Adding...';
        await sendApi('/api/cart', 'POST', {
          product_id: id,
          quantity: 1,
          profile_id: activeProfileId,
        });
        btn.textContent = 'Added ✓';
        btn.disabled = true;
        refreshDrawerCart();
      };
    });
  }

  // -------------------- EVENT LISTENERS --------------------
  edgeTab.onclick = () => {
    drawer.classList.add('open');
    loadProfiles();
  };

  closeDrawer.onclick = () => drawer.classList.remove('open');
  closeModal.onclick = () => cartModal.classList.remove('open');

  manualScanBtn.onclick = () => runQuickScan(true);

  ocrGalleryBtn.onclick = async () => {
    drawerOutput.innerHTML =
      '<div style="font-size:12px;color:#475569;padding:8px 0;">Detecting product label image for Module 3 OCR Pipeline...</div>';
    try {
      const imgs = Array.from(
        document.querySelectorAll(
          '#altImages img, #landingImage, #imgTagWrapperId img, img._0DkuPH, ul.ZqtVYK img, main img'
        )
      )
        .map((el) => el.currentSrc || el.src)
        .filter((src) => src && /^https?:\/\//i.test(src));

      const targetUrl = imgs[imgs.length - 1] || imgs[0];
      if (!targetUrl) {
        drawerOutput.innerHTML =
          '<div style="font-size:12px;color:#be123c;">No product image found on page. Right-click any label image or use the <a href="http://127.0.0.1:5000/scanner" target="_blank" style="color:#15803d;font-weight:700;">Web OCR Scanner</a>.</div>';
        return;
      }

      const scraped = scrapeProductFromPage();
      const { data } = await sendApi('/api/ocr/pipeline', 'POST', {
        image_url: targetUrl,
        product_name: scraped.product_name,
        price: scraped.price,
        currency: scraped.currency,
        profile_id: activeProfileId,
      });

      if (data.fallback_required) {
        drawerOutput.innerHTML =
          '<div style="background:#fef3c7;border:1px solid #fde68a;border-radius:10px;padding:10px;font-size:12px;color:#92400e;">Native tesseract.exe is not installed on this machine. <a href="http://127.0.0.1:5000/scanner" target="_blank" style="color:#15803d;font-weight:800;">Open Web OCR Scanner (Tesseract.js) &rarr;</a></div>';
        return;
      }

      currentPageScan = data;
      renderDrawerOutput(data);
    } catch (err) {
      drawerOutput.innerHTML = `<div style="font-size:12px;color:#be123c;">OCR error: ${err.message}</div>`;
    }
  };

  profileSel.onchange = async () => {
    activeProfileId = Number(profileSel.value);
    await sendApi(`/api/profiles/${activeProfileId}/activate`, 'POST').catch(() => {});
    runQuickScan(true);
    refreshDrawerCart();
  };

  // -------------------- ADD TO CART INTERCEPTOR --------------------
  // Listens on document capture for clicks on Add to Cart / Buy Now buttons
  document.addEventListener(
    'click',
    async (e) => {
      const btn = e.target.closest(
        '#add-to-cart-button, #buy-now-button, input[name="submit.add-to-cart"], button._2KpZ6l._2U9uOA, button.QqFHMw, [data-testid="add-to-cart"], [data-add-to-cart]'
      );

      // Or text check for "Add to Cart" / "Add to Basket" / "BUY NOW"
      const textMatch =
        !btn && e.target.closest('button, a, input[type="submit"]')
          ? e.target.closest('button, a, input[type="submit"]')
          : null;
      const isCartClick =
        btn ||
        (textMatch &&
          /add to (?:cart|basket)|buy now/i.test(textMatch.innerText || textMatch.value || ''));

      if (isCartClick) {
        // Sync product into NutriShield website Cart (/api/external-cart)
        const scraped = scrapeProductFromPage();
        sendApi('/api/external-cart', 'POST', {
          name: scraped.product_name,
          store: scraped.site,
          category: /shampoo|serum|cream|sunscreen|face wash|cleanser|moistur/i.test(scraped.product_name)
            ? 'Cosmetics'
            : 'Food',
          price: scraped.price || 0,
          mrp: scraped.mrp || scraped.price || 0,
          discount_pct: scraped.discount_pct || 0,
          rating: scraped.rating || 4.3,
          reviews: scraped.reviews || '1,200',
          delivery_info: scraped.delivery_info,
          image_url: scraped.image_url,
          store_url: scraped.url,
          ingredients_text: scraped.ingredients_text,
          profile_id: activeProfileId,
        }).catch(() => {});

        // Run scan or show cached scan immediately
        const scan = currentPageScan || (await runQuickScan());
        if (scan) {
          showCartInterceptorModal(scan);
        }
      }
    },
    true
  );

  // Initialize
  loadProfiles();
  if (isProductPage()) {
    setTimeout(() => runQuickScan(), 900);
  }
})();
