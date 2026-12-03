import React, { createContext, useContext, useState, useEffect, useCallback } from 'react'
import { api } from '../api/client'

const AppContext = createContext(null)

export function AppProvider({ children }) {
  const [profiles, setProfiles] = useState([])
  const [activeProfile, setActiveProfile] = useState(null)
  const [cart, setCart] = useState({ items: [], total_cost: 0, item_count: 0, average_health_score: 100 })
  const [cumulative, setCumulative] = useState(null)
  const [loading, setLoading] = useState(true)
  const [backendError, setBackendError] = useState(null)
  const [toast, setToast] = useState(null)

  const showToast = useCallback((message, type = 'success') => {
    setToast({ message, type, id: Date.now() })
    setTimeout(() => {
      setToast((prev) => (prev && Date.now() - prev.id >= 2900 ? null : prev))
    }, 3000)
  }, [])

  const refreshCartAndRisk = useCallback(async (profileId) => {
    try {
      const [cartData, cumData, extData] = await Promise.all([
        api.getCart(profileId),
        api.getCumulativeRisk(profileId),
        api.getExternalCart(profileId).catch(() => ({ item_count: 0, total_cost: 0 })),
      ])
      setCart({
        ...cartData,
        item_count: (cartData.item_count || 0) + (extData.item_count || 0),
      })
      setCumulative(cumData)
    } catch (err) {
      console.error('Failed to refresh cart:', err)
    }
  }, [])

  const loadProfiles = useCallback(async () => {
    try {
      setBackendError(null)
      const data = await api.getProfiles()
      setProfiles(data.profiles || [])
      const active =
        (data.profiles || []).find((p) => p.is_active) || (data.profiles || [])[0] || null
      setActiveProfile(active)
      if (active) {
        await refreshCartAndRisk(active.id)
      }
    } catch (err) {
      setBackendError(err.message || 'Cannot connect to Flask backend on port 5000.')
    } finally {
      setLoading(false)
    }
  }, [refreshCartAndRisk])

  useEffect(() => {
    loadProfiles()
  }, [loadProfiles])

  const switchProfile = async (profileId) => {
    try {
      const res = await api.activateProfile(profileId)
      setActiveProfile(res.profile)
      setProfiles((prev) =>
        prev.map((p) => ({ ...p, is_active: p.id === res.profile.id }))
      )
      await refreshCartAndRisk(res.profile.id)
      showToast(`Switched health profile to "${res.profile.name}"`)
    } catch (err) {
      showToast(err.message, 'error')
    }
  }

  const addProductToCart = async (productId, quantity = 1, productName = 'Product') => {
    try {
      await api.addToCart(productId, quantity, activeProfile?.id)
      await refreshCartAndRisk(activeProfile?.id)
      showToast(`Added "${productName}" to cart`)
    } catch (err) {
      showToast(err.message, 'error')
    }
  }

  const addStoreProductToCart = async (product) => {
    try {
      const off =
        product.mrp && product.mrp > product.price
          ? Math.round(((product.mrp - product.price) / product.mrp) * 100)
          : 0
      await api.addExternalCartItem({
        name: product.name,
        brand: product.brand,
        store: product.store,
        category: product.mainCategory,
        subcategory: product.subcategory,
        price: product.price,
        mrp: product.mrp || product.price,
        discount_pct: off,
        rating: product.rating || 4.3,
        reviews: product.reviews || '1,200',
        delivery_info: `FREE delivery · Usually ships within 24 hours via ${product.store}`,
        image_url: product.image,
        store_url: product.storeUrl,
        ingredients_text: product.ingredients,
        profile_id: activeProfile?.id,
      })
      await refreshCartAndRisk(activeProfile?.id)
      showToast(`Added "${product.name.slice(0, 30)}..." to Cart`)
    } catch (err) {
      showToast(err.message, 'error')
    }
  }

  return (
    <AppContext.Provider
      value={{
        profiles,
        activeProfile,
        cart,
        cumulative,
        loading,
        backendError,
        toast,
        showToast,
        loadProfiles,
        switchProfile,
        refreshCartAndRisk,
        addProductToCart,
        addStoreProductToCart,
      }}
    >
      {children}
    </AppContext.Provider>
  )
}

export function useApp() {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useApp must be used inside AppProvider')
  return ctx
}
