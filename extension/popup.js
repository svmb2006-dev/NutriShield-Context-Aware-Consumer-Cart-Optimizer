const API_BASE = 'http://127.0.0.1:5000';

const statusBanner = document.getElementById('statusBanner');
const profileSelect = document.getElementById('profileSelect');
const scanTabBtn = document.getElementById('scanTabBtn');
const ingredientsInput = document.getElementById('ingredientsInput');
const analyzeBtn = document.getElementById('analyzeBtn');
const ocrFileInput = document.getElementById('ocrFileInput');
const resultContainer = document.getElementById('resultContainer');
const cartTitle = document.getElementById('cartTitle');
const cartSub = document.getElementById('cartSub');
const cumBadge = document.getElementById('cumBadge');

let activeProfileId = null;

function showBanner(msg) {
  statusBanner.textContent = msg;
  statusBanner.classList.remove('hidden');
}

function hideBanner() {
  statusBanner.classList.add('hidden');
}

async function apiFetch(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, options);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `API Error (${res.status})`);
  return data;
}

function badgeCls(level) {
  if (level === 'Safe' || level === 'Low Risk') return 'safe';
  if (level === 'High Risk') return 'high';
  return 'caution';
}

async function loadInitialState() {
  try {
    hideBanner();
    const profRes = await apiFetch('/api/profiles');
    const profiles = profRes.profiles || [];
    profileSelect.innerHTML = '';
    profiles.forEach((p) => {
      const opt = document.createElement('option');
      opt.value = p.id;
      opt.textContent = p.name;
      if (p.is_active) {
        opt.selected = true;
        activeProfileId = p.id;
      }
      profileSelect.appendChild(opt);
    });
    if (!activeProfileId && profiles[0]) activeProfileId = profiles[0].id;
    await refreshCartAndRisk();

    // If right-click context menu stored a recent scan, show it
    const stored = await chrome.storage.local.get('lastQuickScan');
    if (stored.lastQuickScan) {
      renderResult(stored.lastQuickScan);
      chrome.storage.local.remove('lastQuickScan');
    }
  } catch (err) {
    showBanner(
      'Cannot connect to NutriShield backend at http://127.0.0.1:5000. Run "python app.py" in nutrishield/backend first.'
    );
  }
}

async function refreshCartAndRisk() {
  if (!activeProfileId) return;
  try {
    const [cart, cum] = await Promise.all([
      apiFetch(`/api/cart?profile_id=${activeProfileId}`),
      apiFetch(`/api/cart/cumulative?profile_id=${activeProfileId}`),
    ]);
    cartTitle.textContent = `Cart: ${cart.item_count} item(s) · $${Number(cart.total_cost).toFixed(2)}`;
    cumBadge.textContent = cum.overall_risk_level;
    cumBadge.className = `badge ${badgeCls(cum.overall_risk_level)}`;
    cartSub.textContent =
      cart.item_count > 0
        ? `Avg Score: ${cart.average_health_score}/100 · Sugar ${cum.totals.sugar_g}g · Sodium ${cum.totals.sodium_mg}mg`
        : 'Add items from NutriShield or extension swaps to optimize your cart.';
  } catch {
    // ignore
  }
}

function renderResult(res) {
  const a = res.analysis;
  const claims = res.claims_analysis?.claims || [];
  const alts = res.alternatives || [];

  const flagsHtml = a.flagged_ingredients.length
    ? a.flagged_ingredients
        .slice(0, 6)
        .map(
          (f) => `
          <div class="flag-item">
            <div class="row">
              <strong>${f.ingredient}</strong>
              <span class="badge ${f.severity === 'Critical' || f.severity === 'High' ? 'high' : 'caution'}">${f.severity}</span>
            </div>
            <p>${f.explanation}</p>
          </div>`
        )
        .join('')
    : '<div class="flag-item" style="color:#166534;">No risky ingredients flagged for your health profile.</div>';

  const claimsHtml = claims.length
    ? `<div>
        <label style="margin-top:4px;">Marketing Claims (${res.claims_analysis.misleading_count} misleading)</label>
        ${claims
          .map(
            (c) => `
            <div class="flag-item" style="margin-top:5px;">
              <div class="row">
                <strong>"${c.claim}"</strong>
                <span class="badge ${c.status === 'Misleading' ? 'high' : c.status === 'Verified' ? 'safe' : 'caution'}">${c.status}</span>
              </div>
              <p>${c.explanation}</p>
            </div>`
          )
          .join('')}
      </div>`
    : '';

  const v = res.cost_effectiveness || {
    is_cost_effective: a.risk_level === 'Safe',
    cost_effectiveness_verdict: a.risk_level === 'Safe' ? 'Cost-Effective' : 'Fair Value',
    cost_explanation: 'Analysis based on ingredient quality and current price point.',
    bottom_line: a.summary,
    price_display: 'Current Price',
  };

  const altsHtml = alts.length
    ? `<div>
        <label style="margin-top:6px;">Healthier Affordable Alternatives (±15%)</label>
        ${alts
          .map(
            (alt) => `
            <div class="alt-item" style="margin-top:5px;">
              <div class="row">
                <strong>${alt.name}</strong>
                <span class="badge safe">${alt.health_score}/100</span>
              </div>
              <div class="row" style="margin-top:5px;">
                <span class="hint" style="margin:0;">${alt.price_display || `$${alt.price.toFixed(2)}`} · +${alt.score_improvement} pts cleaner</span>
                <button class="btn-secondary" data-add-alt="${alt.id}" style="width:auto;padding:4px 9px;font-size:11px;">+ Add to Cart</button>
              </div>
            </div>`
          )
          .join('')}
      </div>`
    : '';

  resultContainer.innerHTML = `
    <div class="result-card">
      <div class="row">
        <strong style="font-size:13px;">${res.product_name}</strong>
        <span class="badge" style="background:#f1f5f9;color:#334155;">${v.price_display}</span>
      </div>

      <!-- Health & Cost-Effectiveness Verdict Cards -->
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:6px;">
        <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:8px 10px;">
          <div style="font-size:10px;font-weight:700;text-transform:uppercase;color:#64748b;">Health Analysis</div>
          <div style="font-size:12.5px;font-weight:800;margin-top:2px;color:${a.risk_level === 'Safe' ? '#15803d' : a.risk_level === 'Caution' ? '#b45309' : '#b91c1c'}">
            ${a.risk_level === 'Safe' ? '✅ Healthy' : a.risk_level === 'Caution' ? '⚠️ Caution' : '❌ Unhealthy'} (${a.health_score})
          </div>
        </div>

        <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:8px 10px;">
          <div style="font-size:10px;font-weight:700;text-transform:uppercase;color:#64748b;">Cost-Effectiveness</div>
          <div style="font-size:12.5px;font-weight:800;margin-top:2px;color:${v.is_cost_effective ? '#15803d' : '#b91c1c'}">
            ${v.is_cost_effective ? '💰 Great Value' : '⚠️ Overpriced'}
          </div>
        </div>
      </div>

      <div style="font-size:11.5px;color:#334155;background:#f8fafc;border:1px solid #e2e8f0;border-radius:9px;padding:8px 10px;margin-top:4px;line-height:1.4;">
        ${v.cost_explanation}
      </div>

      <label style="margin:4px 0 0;">Flagged Ingredients (${a.flagged_count})</label>
      ${flagsHtml}
      ${claimsHtml}
      ${altsHtml}
    </div>
  `;
  resultContainer.classList.remove('hidden');

  resultContainer.querySelectorAll('[data-add-alt]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const pid = Number(btn.getAttribute('data-add-alt'));
      await apiFetch('/api/cart', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ product_id: pid, quantity: 1, profile_id: activeProfileId }),
      });
      btn.textContent = 'Added ✓';
      btn.disabled = true;
      refreshCartAndRisk();
    });
  });
}

profileSelect.addEventListener('change', async () => {
  activeProfileId = Number(profileSelect.value);
  await apiFetch(`/api/profiles/${activeProfileId}/activate`, { method: 'POST' }).catch(() => {});
  refreshCartAndRisk();
});

scanTabBtn.addEventListener('click', async () => {
  hideBanner();
  scanTabBtn.textContent = 'Scanning page...';
  scanTabBtn.disabled = true;
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) throw new Error('No active browser tab found.');

    // Execute universal scraper directly on the active tab (works on ANY website!)
    const [{ result: scraped }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => {
        const title =
          document.querySelector('#productTitle')?.textContent ||
          document.querySelector('span.VU-ZEz')?.textContent ||
          document.querySelector('h1')?.textContent ||
          document.title ||
          'Web Product';
        const bodyText = (document.body.innerText || '').slice(0, 6000);
        let ing = document.querySelector('[data-nutrishield-ingredients]')?.textContent?.trim() || '';
        if (!ing) {
          const m = bodyText.match(/ingredients?\s*[:\-]\s*([^\n\r]{15,700})/i);
          if (m) ing = m[1].trim();
        }
        let price = null;
        let currency = 'USD';
        const inr = bodyText.match(/₹\s?([\d,]+(?:\.\d{1,2})?)/);
        const usd = bodyText.match(/\$\s?([\d,]+(?:\.\d{1,2})?)/);
        if (inr) {
          price = parseFloat(inr[1].replace(/,/g, ''));
          currency = 'INR';
        } else if (usd) {
          price = parseFloat(usd[1].replace(/,/g, ''));
        }
        return {
          product_name: title.trim().slice(0, 140),
          ingredients_text: ing,
          page_text: bodyText.slice(0, 4000),
          price,
          currency,
        };
      },
    });

    const res = await apiFetch('/api/extension/quick-scan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...scraped,
        profile_id: activeProfileId,
        source: 'extension-popup',
      }),
    });
    if (res.extracted_ingredients) ingredientsInput.value = res.extracted_ingredients;
    renderResult(res);
  } catch (err) {
    showBanner(err.message || 'Could not scan this tab. Try pasting ingredients below.');
  } finally {
    scanTabBtn.textContent = 'Scan Active Shopping Page';
    scanTabBtn.disabled = false;
  }
});

analyzeBtn.addEventListener('click', async () => {
  const txt = ingredientsInput.value.trim();
  if (!txt) {
    showBanner('Please paste an ingredient list first.');
    return;
  }
  hideBanner();
  analyzeBtn.textContent = 'Analyzing...';
  analyzeBtn.disabled = true;
  try {
    const res = await apiFetch('/api/extension/quick-scan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        product_name: 'Pasted Product Label',
        ingredients_text: txt,
        page_text: txt,
        profile_id: activeProfileId,
        source: 'extension-manual',
      }),
    });
    renderResult(res);
  } catch (err) {
    showBanner(err.message);
  } finally {
    analyzeBtn.textContent = 'Analyze Text';
    analyzeBtn.disabled = false;
  }
});

ocrFileInput.addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  hideBanner();
  showBanner('Running Module 3 OCR Pipeline on uploaded label...');
  try {
    const form = new FormData();
    form.append('image', file);
    form.append('product_name', file.name.replace(/\.[^.]+$/, ''));
    if (activeProfileId) form.append('profile_id', String(activeProfileId));

    const res = await fetch(`${API_BASE}/api/ocr/pipeline`, {
      method: 'POST',
      body: form,
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'OCR Pipeline failed');

    if (data.fallback_required) {
      showBanner(
        'Native tesseract.exe is not installed on Windows — opening the NutriShield Web OCR Scanner (Tesseract.js)...'
      );
      chrome.tabs.create({ url: `${API_BASE}/scanner` });
      return;
    }

    hideBanner();
    if (data.extracted_ingredients) ingredientsInput.value = data.extracted_ingredients;
    renderResult(data);
  } catch (err) {
    showBanner(err.message || 'OCR Pipeline error.');
  } finally {
    ocrFileInput.value = '';
  }
});

loadInitialState();
