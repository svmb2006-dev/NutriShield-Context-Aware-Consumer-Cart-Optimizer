/**
 * NutriShield MV3 Background Service Worker
 * - Proxies API calls to Flask (http://127.0.0.1:5000) so HTTPS shopping sites
 *   like Amazon and Flipkart never hit mixed-content errors.
 * - Registers a right-click context menu: "Analyze with NutriShield".
 */

const DEFAULT_API_BASE = 'http://127.0.0.1:5000';

async function getApiBase() {
  const stored = await chrome.storage.sync.get({ apiBase: DEFAULT_API_BASE });
  return (stored.apiBase || DEFAULT_API_BASE).replace(/\/$/, '');
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: 'nutrishield-analyze-selection',
    title: 'Analyze selected ingredients with NutriShield',
    contexts: ['selection'],
  });
  chrome.contextMenus.create({
    id: 'nutrishield-ocr-image',
    title: 'Scan Food Label Image with NutriShield OCR',
    contexts: ['image'],
  });
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (!tab?.id) return;
  const apiBase = await getApiBase();

  if (info.menuItemId === 'nutrishield-analyze-selection' && info.selectionText) {
    try {
      const res = await fetch(`${apiBase}/api/extension/quick-scan`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          product_name: tab.title || 'Selected Ingredients',
          ingredients_text: info.selectionText,
          page_text: info.selectionText,
          source: 'extension-context-menu',
        }),
      });
      const data = await res.json();
      chrome.tabs.sendMessage(tab.id, {
        type: 'NUTRISHIELD_SHOW_RESULT',
        payload: data,
      }).catch(() => {
        chrome.storage.local.set({ lastQuickScan: data });
      });
    } catch (err) {
      console.error('NutriShield context menu scan failed:', err);
    }
  }

  if (info.menuItemId === 'nutrishield-ocr-image' && info.srcUrl) {
    try {
      const res = await fetch(`${apiBase}/api/ocr/pipeline`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          image_url: info.srcUrl,
          product_name: tab.title || 'OCR Label Scan',
        }),
      });
      const data = await res.json();
      if (data.fallback_required) {
        // Open NutriShield Web OCR Scanner if native tesseract.exe isn't on host
        chrome.tabs.create({ url: `${apiBase}/scanner` });
        return;
      }
      chrome.tabs.sendMessage(tab.id, {
        type: 'NUTRISHIELD_SHOW_RESULT',
        payload: data,
      }).catch(() => {
        chrome.storage.local.set({ lastQuickScan: data });
      });
    } catch (err) {
      console.error('NutriShield OCR image scan failed:', err);
    }
  }
});

// Relay API requests from content scripts (on HTTPS Amazon/Flipkart) to local Flask API
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type !== 'NUTRISHIELD_API_REQUEST') return false;

  (async () => {
    try {
      const apiBase = await getApiBase();
      const { path, method = 'GET', body } = message;
      const opts = { method, headers: {} };
      if (body !== undefined) {
        opts.headers['Content-Type'] = 'application/json';
        opts.body = JSON.stringify(body);
      }
      const res = await fetch(`${apiBase}${path}`, opts);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        sendResponse({ ok: false, error: data.error || `HTTP ${res.status}` });
      } else {
        sendResponse({ ok: true, data, apiBase });
      }
    } catch (err) {
      sendResponse({
        ok: false,
        error: 'Cannot reach NutriShield Flask backend on http://127.0.0.1:5000. Start python app.py first.',
      });
    }
  })();

  return true; // keep async message channel open
});
