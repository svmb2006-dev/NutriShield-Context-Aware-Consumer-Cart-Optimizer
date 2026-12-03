const API_BASE = import.meta.env.VITE_API_BASE || '/api'

async function request(path, options = {}) {
  const isFormData = options.body instanceof FormData
  const headers = isFormData
    ? { ...(options.headers || {}) }
    : { 'Content-Type': 'application/json', ...(options.headers || {}) }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  })

  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`)
  }
  return data
}

export const api = {
  // Health check & summary
  getHealth: () => request('/health'),

  // Health Profiles
  getProfiles: () => request('/profiles'),
  createProfile: (payload) =>
    request('/profiles', { method: 'POST', body: JSON.stringify(payload) }),
  updateProfile: (id, payload) =>
    request(`/profiles/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteProfile: (id) =>
    request(`/profiles/${id}`, { method: 'DELETE' }),
  activateProfile: (id) =>
    request(`/profiles/${id}/activate`, { method: 'POST' }),

  // Products
  getProducts: (params = {}) => {
    const query = new URLSearchParams()
    if (params.search) query.set('search', params.search)
    if (params.category && params.category !== 'All') query.set('category', params.category)
    if (params.profile_id) query.set('profile_id', params.profile_id)
    const qs = query.toString()
    return request(`/products${qs ? `?${qs}` : ''}`)
  },
  getProductDetail: (id, profileId) =>
    request(`/products/${id}${profileId ? `?profile_id=${profileId}` : ''}`),

  // Ingredient Analysis & OCR
  analyzeIngredients: (payload) =>
    request('/analyze', { method: 'POST', body: JSON.stringify(payload) }),
  runServerOcr: (file) => {
    const form = new FormData()
    form.append('image', file)
    return request('/ocr', { method: 'POST', body: form })
  },
  runOcrPipeline: (file, meta = {}) => {
    const form = new FormData()
    form.append('image', file)
    if (meta.product_name) form.append('product_name', meta.product_name)
    if (meta.profile_id) form.append('profile_id', String(meta.profile_id))
    if (meta.marketing_claims?.length) {
      form.append('marketing_claims', JSON.stringify(meta.marketing_claims))
    }
    return request('/ocr/pipeline', { method: 'POST', body: form })
  },
  completeOcrPipeline: (payload) =>
    request('/ocr/pipeline', { method: 'POST', body: JSON.stringify(payload) }),
  getScans: (profileId) =>
    request(`/scans${profileId ? `?profile_id=${profileId}` : ''}`),
  getSampleLabels: () => request('/sample-labels'),

  // Shopping Cart
  getCart: (profileId) =>
    request(`/cart${profileId ? `?profile_id=${profileId}` : ''}`),
  addToCart: (productId, quantity = 1, profileId) =>
    request('/cart', {
      method: 'POST',
      body: JSON.stringify({ product_id: productId, quantity, profile_id: profileId }),
    }),
  updateCartItem: (itemId, quantity) =>
    request(`/cart/${itemId}`, {
      method: 'PUT',
      body: JSON.stringify({ quantity }),
    }),
  removeCartItem: (itemId) =>
    request(`/cart/${itemId}`, { method: 'DELETE' }),
  clearCart: (profileId) =>
    request(`/cart${profileId ? `?profile_id=${profileId}` : ''}`, {
      method: 'DELETE',
    }),

  // Cart Optimization (±15% budget constraint) & Cumulative Risk Tracking
  optimizeCart: (profileId, tolerance = 0.15) =>
    request(`/cart/optimize?tolerance=${tolerance}${profileId ? `&profile_id=${profileId}` : ''}`),
  applyOptimization: (swaps, profileId) =>
    request('/cart/apply-optimization', {
      method: 'POST',
      body: JSON.stringify({ swaps, profile_id: profileId }),
    }),
  getCumulativeRisk: (profileId) =>
    request(`/cart/cumulative${profileId ? `?profile_id=${profileId}` : ''}`),

  // Amazon & Flipkart External Cart
  getExternalCart: (profileId) =>
    request(`/external-cart${profileId ? `?profile_id=${profileId}` : ''}`),
  addExternalCartItem: (payload) =>
    request('/external-cart', { method: 'POST', body: JSON.stringify(payload) }),
  updateExternalCartItem: (itemId, payload) =>
    request(`/external-cart/${itemId}`, { method: 'PUT', body: JSON.stringify(payload) }),
  removeExternalCartItem: (itemId) =>
    request(`/external-cart/${itemId}`, { method: 'DELETE' }),
  ocrExternalCartItem: (itemId, fileOrText) => {
    if (typeof fileOrText === 'string') {
      return request(`/external-cart/${itemId}/ocr`, {
        method: 'POST',
        body: JSON.stringify({ ocr_text: fileOrText }),
      })
    }
    const form = new FormData()
    form.append('image', fileOrText)
    return request(`/external-cart/${itemId}/ocr`, { method: 'POST', body: form })
  },
}
