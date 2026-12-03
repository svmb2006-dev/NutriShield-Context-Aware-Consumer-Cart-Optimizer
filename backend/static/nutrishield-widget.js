/**
 * NutriShield Embeddable Widget (Buyhatke-Style 1-Line Integration for any Web App)
 * Usage: <script src="http://127.0.0.1:5000/widget.js" data-api="http://127.0.0.1:5000"></script>
 */
(function () {
  if (window.__NUTRISHIELD_WIDGET_LOADED__) return;
  window.__NUTRISHIELD_WIDGET_LOADED__ = true;
  const s = document.currentScript;
  const API =
    (s && s.getAttribute('data-api')) || (s ? new URL(s.src).origin : 'http://127.0.0.1:5000');

  const host = document.createElement('div');
  host.id = 'nutrishield-widget-root';
  host.style.cssText = 'position:fixed;bottom:20px;right:20px;z-index:2147483647;pointer-events:none;';
  document.body.appendChild(host);

  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `
    <style>
      * { box-sizing: border-box; font-family: Inter, system-ui, -apple-system, sans-serif; pointer-events: auto; }
      .fab {
        display: flex; align-items: center; gap: 8px; background: #16a34a; color: #fff;
        border: none; border-radius: 999px; padding: 12px 18px; font-size: 13.5px; font-weight: 800;
        cursor: pointer; box-shadow: 0 10px 25px rgba(22, 163, 74, 0.35);
      }
      .fab:hover { background: #15803d; }

      /* Buyhatke Add-to-Cart Interceptor Modal */
      .modal {
        display: none; width: 400px; max-width: calc(100vw - 36px); background: #fff;
        border: 2px solid #86efac; border-radius: 18px; box-shadow: 0 20px 50px rgba(15,23,42,0.3);
        overflow: hidden; flex-direction: column; margin-bottom: 12px;
        animation: slideUp 0.3s cubic-bezier(0.16, 1, 0.3, 1) forwards;
      }
      .modal.open { display: flex; }
      @keyframes slideUp { from { opacity: 0; transform: translateY(20px); } to { opacity: 1; transform: translateY(0); } }

      .hdr {
        background: linear-gradient(135deg, #15803d, #16a34a); color: #fff;
        padding: 12px 16px; display: flex; justify-content: space-between; align-items: center;
      }
      .hdr strong { font-size: 14.5px; }
      .close-btn { background: none; border: none; color: #fff; font-size: 20px; cursor: pointer; }

      .body { padding: 14px 16px; overflow-y: auto; display: flex; flex-direction: column; gap: 10px; font-size: 12.5px; max-height: 70vh; }
      .vgrid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
      .vcard { border: 1px solid #e2e8f0; border-radius: 10px; padding: 8px 10px; background: #f8fafc; }
      .vtitle { font-size: 10px; font-weight: 700; text-transform: uppercase; color: #64748b; }
      .vval { font-size: 13px; font-weight: 800; margin-top: 2px; }

      .safe { color: #15803d; }
      .caution { color: #b45309; }
      .high { color: #be123c; }

      .alt-card {
        background: #f0fdf4; border: 1.5px dashed #22c55e; border-radius: 12px; padding: 10px 12px;
      }
      .btn {
        width: 100%; background: #16a34a; color: #fff; border: none; border-radius: 10px;
        padding: 9px 12px; font-size: 12.5px; font-weight: 800; cursor: pointer;
      }
      .btn:hover { background: #15803d; }
      .btn-sec {
        background: #ffffff; color: #334155; border: 1px solid #cbd5e1;
        border-radius: 8px; padding: 7px 10px; font-size: 12px; font-weight: 700; cursor: pointer;
      }
    </style>

    <div class="modal" id="modal">
      <div class="hdr">
        <strong>🛒 NutriShield Cart Check</strong>
        <button class="close-btn" id="closeBtn">&times;</button>
      </div>
      <div class="body" id="modalBody">
        <div style="text-align:center;color:#64748b;padding:12px 0;">Scanning product ingredients...</div>
      </div>
    </div>

    <button class="fab" id="fabBtn">&#128737; NutriShield</button>
  `;

  const modal = root.getElementById('modal');
  const modalBody = root.getElementById('modalBody');
  const fabBtn = root.getElementById('fabBtn');
  const closeBtn = root.getElementById('closeBtn');

  closeBtn.onclick = () => modal.classList.remove('open');
  fabBtn.onclick = () => {
    modal.classList.toggle('open');
    if (modal.classList.contains('open')) triggerScan();
  };

  async function triggerScan() {
    modalBody.innerHTML = '<div style="text-align:center;color:#64748b;padding:12px 0;">Analyzing ingredients and cost-effectiveness...</div>';
    const text = (document.body.innerText || '').slice(0, 4000);
    const title = (document.querySelector('h1')?.textContent || document.title || 'Web Product').trim();
    let price = null;
    let currency = 'USD';
    const inr = text.match(/₹\s?([\d,]+(?:\.\d{1,2})?)/);
    const usd = text.match(/\$\s?([\d,]+(?:\.\d{1,2})?)/);
    if (inr) {
      price = parseFloat(inr[1].replace(/,/g, ''));
      currency = 'INR';
    } else if (usd) {
      price = parseFloat(usd[1].replace(/,/g, ''));
    }

    try {
      const res = await fetch(`${API}/api/extension/quick-scan`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ product_name: title, page_text: text, price, currency, source: 'widget' }),
      }).then((r) => r.json());

      const a = res.analysis;
      const v = res.cost_effectiveness;
      const alts = res.alternatives || [];
      const bestAlt = alts[0];

      modalBody.innerHTML = `
        <div>
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <strong style="font-size:13.5px;">${res.product_name}</strong>
            <span style="font-weight:800;font-size:12px;background:#f1f5f9;padding:2px 7px;border-radius:999px;">${v.price_display}</span>
          </div>
          <div style="font-size:11.5px;color:#475569;margin-top:3px;">${v.bottom_line}</div>
        </div>

        <div class="vgrid">
          <div class="vcard">
            <div class="vtitle">Health Analysis</div>
            <div class="vval ${a.risk_level === 'Safe' ? 'safe' : a.risk_level === 'Caution' ? 'caution' : 'high'}">
              ${a.risk_level === 'Safe' ? '✅ Healthy' : a.risk_level === 'Caution' ? '⚠️ Caution' : '❌ Unhealthy'} (${a.health_score}/100)
            </div>
          </div>
          <div class="vcard">
            <div class="vtitle">Cost-Effectiveness</div>
            <div class="vval ${v.is_cost_effective ? 'safe' : 'high'}">
              ${v.is_cost_effective ? '💰 Great Value' : '⚠️ Overpriced'}
            </div>
          </div>
        </div>

        <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:8px 10px;font-size:11.5px;">
          ${v.cost_explanation}
        </div>

        ${
          bestAlt
            ? `
          <div class="alt-card">
            <div style="font-size:11px;font-weight:800;color:#15803d;text-transform:uppercase;">💡 Healthier Swap Available (±15% Budget)</div>
            <div style="font-weight:700;font-size:13px;margin:3px 0;">${bestAlt.name}</div>
            <div style="font-size:11.5px;color:#166534;margin-bottom:8px;">Score: ${bestAlt.health_score}/100 (+${bestAlt.score_improvement} pts cleaner!) · ${bestAlt.price_display}</div>
            <button class="btn" id="swapAltBtn">Swap with Healthier Alternative</button>
          </div>
        `
            : ''
        }

        <div style="display:flex;justify-content:space-between;align-items:center;border-top:1px solid #e2e8f0;padding-top:8px;">
          <button class="btn-sec" id="dismissBtn">Continue Adding</button>
          <a href="${API}/cart" target="_blank" style="color:#15803d;font-weight:800;text-decoration:none;font-size:12px;">Open Full App &rarr;</a>
        </div>
      `;

      modal.classList.add('open');

      const swapBtn = root.getElementById('swapAltBtn');
      if (swapBtn && bestAlt) {
        swapBtn.onclick = async () => {
          swapBtn.textContent = 'Adding to Cart...';
          await fetch(`${API}/api/cart`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ product_id: bestAlt.id, quantity: 1 }),
          });
          swapBtn.textContent = 'Swapped ✓';
          swapBtn.disabled = true;
          setTimeout(() => modal.classList.remove('open'), 1200);
        };
      }

      root.getElementById('dismissBtn').onclick = () => modal.classList.remove('open');
    } catch (err) {
      modalBody.innerHTML = `<div style="color:#be123c;padding:12px 0;">Could not scan product: ${err.message}</div>`;
    }
  }

  // Intercept Add to Cart clicks anywhere on the host page
  document.addEventListener(
    'click',
    (e) => {
      const btn = e.target.closest(
        '#add-to-cart-button, #buy-now-button, input[name="submit.add-to-cart"], button._2KpZ6l._2U9uOA, button.btn-add-cart, [data-add-to-cart]'
      );
      const textMatch =
        !btn && e.target.closest('button, a, input[type="submit"]')
          ? e.target.closest('button, a, input[type="submit"]')
          : null;
      const isCart =
        btn ||
        (textMatch &&
          /add to (?:cart|basket)|buy now/i.test(textMatch.innerText || textMatch.value || ''));

      if (isCart) {
        modal.classList.add('open');
        triggerScan();
      }
    },
    true
  );
})();
