import React, { useEffect, useState, useCallback } from 'react'
import {
  ShoppingCart,
  Trash2,
  Plus,
  Minus,
  Star,
  Truck,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  ArrowRight,
  ExternalLink,
} from 'lucide-react'
import { useApp } from '../context/AppContext'
import { api } from '../api/client'

function StoreIcon({ store }) {
  if (store === 'Amazon') {
    return (
      <svg viewBox="0 0 24 24" className="w-6 h-6" aria-hidden="true">
        <text
          x="12"
          y="14"
          textAnchor="middle"
          fontFamily="Arial, sans-serif"
          fontSize="14"
          fontWeight="bold"
          fill="#0f172a"
        >
          a
        </text>
        <path
          d="M4 17.5 Q12 22 20 16.5"
          fill="none"
          stroke="#f59e0b"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <path
          d="M17.5 15.2 L20.4 16.4 L18.8 19.1"
          fill="none"
          stroke="#f59e0b"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    )
  }
  return (
    <svg viewBox="0 0 24 24" className="w-6 h-6" aria-hidden="true">
      <rect x="4" y="6" width="16" height="15" rx="3" fill="#2563eb" />
      <path
        d="M8.5 6 V4.5 A3.5 3.5 0 0 1 15.5 4.5 V6"
        fill="none"
        stroke="#facc15"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <text
        x="12"
        y="17.5"
        textAnchor="middle"
        fontFamily="Arial, sans-serif"
        fontSize="12"
        fontWeight="bold"
        fontStyle="italic"
        fill="#facc15"
      >
        f
      </text>
    </svg>
  )
}

export default function CartOptimizerPage() {
  const { activeProfile, refreshCartAndRisk, showToast } = useApp()
  const [extCart, setExtCart] = useState({ items: [], item_count: 0, total_cost: 0, total_savings: 0 })
  const [loading, setLoading] = useState(true)

  const loadExternalCart = useCallback(async () => {
    setLoading(true)
    try {
      const data = await api.getExternalCart(activeProfile?.id)
      setExtCart(data)
    } catch (err) {
      console.error(err)
    } finally {
      setLoading(false)
    }
  }, [activeProfile?.id])

  useEffect(() => {
    loadExternalCart()
  }, [loadExternalCart])

  const handleQty = async (item, delta) => {
    const nextQty = item.quantity + delta
    try {
      if (nextQty <= 0) {
        await api.removeExternalCartItem(item.id)
      } else {
        await api.updateExternalCartItem(item.id, { quantity: nextQty })
      }
      await loadExternalCart()
      await refreshCartAndRisk(activeProfile?.id)
    } catch (err) {
      showToast(err.message, 'error')
    }
  }

  const handleRemove = async (id) => {
    try {
      await api.removeExternalCartItem(id)
      await loadExternalCart()
      await refreshCartAndRisk(activeProfile?.id)
      showToast('Removed from Cart')
    } catch (err) {
      showToast(err.message, 'error')
    }
  }

  const handleSwapWithRecommended = async (oldItem, rec) => {
    try {
      await api.removeExternalCartItem(oldItem.id)
      const off =
        rec.mrp && rec.mrp > rec.price
          ? Math.round(((rec.mrp - rec.price) / rec.mrp) * 100)
          : 0
      await api.addExternalCartItem({
        name: rec.name,
        brand: rec.brand,
        store: rec.store,
        category: oldItem.category,
        subcategory: rec.subcategory,
        price: rec.price,
        mrp: rec.mrp || rec.price,
        discount_pct: off,
        rating: rec.rating || 4.3,
        reviews: '1,500',
        delivery_info: `FREE delivery · Usually ships within 24 hours via ${rec.store}`,
        image_url: rec.image,
        store_url: rec.storeUrl,
        ingredients_text: oldItem.ingredients_text,
        profile_id: activeProfile?.id,
      })
      await loadExternalCart()
      await refreshCartAndRisk(activeProfile?.id)
      showToast(`Swapped with "${rec.name.slice(0, 32)}..."`)
    } catch (err) {
      showToast(err.message, 'error')
    }
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="card p-6 h-40 animate-pulse bg-slate-100/70" />
        <div className="card p-6 h-40 animate-pulse bg-slate-100/70" />
      </div>
    )
  }

  if (!extCart.items || extCart.items.length === 0) {
    return (
      <div className="card p-12 text-center space-y-3">
        <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
          <ShoppingCart className="w-6 h-6" />
        </div>
        <h2 className="text-lg font-bold text-slate-900">Cart</h2>
        <p className="text-sm text-slate-500">
          Your cart is empty. Add products on Amazon, Flipkart, or from the Home page.
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Cart Summary Header */}
      <div className="card p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">
            Cart ({extCart.item_count} item{extCart.item_count === 1 ? '' : 's'})
          </h1>
        </div>
        <div className="flex items-center gap-6">
          {extCart.total_savings > 0 && (
            <div className="text-right">
              <p className="text-[11px] font-semibold text-emerald-700">Total Discount Savings</p>
              <p className="text-sm font-extrabold text-emerald-700">
                -₹{Math.round(extCart.total_savings)}
              </p>
            </div>
          )}
          <div className="text-right">
            <p className="text-[11px] font-semibold text-slate-500">Cart Total</p>
            <p className="text-2xl font-extrabold text-slate-900">
              ₹{Math.round(extCart.total_cost)}
            </p>
          </div>
        </div>
      </div>

      {/* Cart Items */}
      <div className="space-y-5">
        {extCart.items.map((item) => {
          const analysis = item.analysis || {}
          const positives = analysis.positives || []
          const negatives = analysis.flagged_ingredients || []
          const ce = item.cost_effectiveness || {}
          const recs = item.similar_products || []

          return (
            <div key={item.id} className="card p-5 space-y-5">
              {/* Top Product Info Row (Amazon / Flipkart Style) */}
              <div className="flex flex-col md:flex-row gap-5">
                {/* Product Photo */}
                <div className="w-full md:w-40 h-40 rounded-xl border border-slate-200 bg-white p-3 flex items-center justify-center shrink-0">
                  {item.image_url ? (
                    <img
                      src={item.image_url}
                      alt={item.name}
                      className="max-h-full max-w-full object-contain"
                    />
                  ) : (
                    <ShoppingCart className="w-10 h-10 text-slate-300" />
                  )}
                </div>

                {/* Details: Title, Rating, Price, Discount, Delivery */}
                <div className="flex-1 space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span className="text-[11px] font-semibold text-emerald-700">
                        {item.subcategory || item.category}
                      </span>
                      <h2 className="text-base font-bold text-slate-900 leading-snug">
                        {item.name}
                      </h2>
                    </div>
                    {item.store_url && (
                      <a
                        href={item.store_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={`Open on ${item.store}`}
                        className="p-1 hover:scale-110 transition shrink-0"
                      >
                        <StoreIcon store={item.store} />
                      </a>
                    )}
                  </div>

                  {/* Rating & Reviews */}
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-0.5 rounded bg-emerald-600 text-white px-1.5 py-0.5 text-[11px] font-bold">
                      {item.rating}
                      <Star className="w-2.5 h-2.5 fill-current" />
                    </span>
                    <span className="text-xs text-slate-500">({item.reviews})</span>
                  </div>

                  {/* Price, MRP & Discount */}
                  <div className="flex flex-wrap items-baseline gap-2.5">
                    <span className="text-2xl font-extrabold text-slate-900">
                      ₹{Math.round(item.price)}
                    </span>
                    {item.mrp > item.price && (
                      <span className="text-sm text-slate-400 line-through">
                        ₹{Math.round(item.mrp)}
                      </span>
                    )}
                    {item.discount_pct > 0 && (
                      <span className="text-xs font-extrabold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                        {item.discount_pct}% off
                      </span>
                    )}
                    <span
                      className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${
                        ce.is_cost_effective
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-rose-50 text-rose-700'
                      }`}
                    >
                      {ce.cost_effectiveness_verdict || 'Evaluated'}
                    </span>
                  </div>

                  {/* Delivery Details */}
                  <div className="flex items-center gap-1.5 text-xs text-slate-600">
                    <Truck className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>{item.delivery_info}</span>
                  </div>

                  {/* Quantity, Buy This Now & Remove */}
                  <div className="flex flex-wrap items-center gap-3 pt-2">
                    <div className="inline-flex items-center border border-slate-200 rounded-xl overflow-hidden">
                      <button
                        type="button"
                        onClick={() => handleQty(item, -1)}
                        className="p-2 hover:bg-slate-100 text-slate-700"
                        aria-label="Decrease quantity"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="px-3 text-sm font-bold text-slate-900">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleQty(item, 1)}
                        className="p-2 hover:bg-slate-100 text-slate-700"
                        aria-label="Increase quantity"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {item.store_url ? (
                      <a
                        href={item.store_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-primary text-xs py-2"
                      >
                        <ShoppingCart className="w-3.5 h-3.5" />
                        Buy This Now
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={() => showToast(`Proceeding to buy "${item.name.slice(0, 30)}..."`)}
                        className="btn-primary text-xs py-2"
                      >
                        <ShoppingCart className="w-3.5 h-3.5" />
                        Buy This Now
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleRemove(item.id)}
                      className="btn-outline text-xs py-2 text-rose-600 hover:bg-rose-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Remove
                    </button>
                  </div>
                </div>
              </div>

              {/* OCR Ingredient Positives & Negatives */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-slate-100">
                {/* Positives */}
                <div className="rounded-xl bg-emerald-50/60 border border-emerald-200 p-4 space-y-2">
                  <h3 className="text-xs font-extrabold uppercase tracking-wide text-emerald-800 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    Positives ({positives.length})
                  </h3>
                  {positives.length === 0 ? (
                    <p className="text-xs text-slate-600">
                      Upload an ingredient label photo via OCR to uncover beneficial ingredients.
                    </p>
                  ) : (
                    <ul className="space-y-1.5">
                      {positives.map((pos, idx) => (
                        <li key={idx} className="text-xs text-emerald-950">
                          <strong>{pos.title}:</strong> {pos.detail}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {/* Negatives */}
                <div className="rounded-xl bg-rose-50/60 border border-rose-200 p-4 space-y-2">
                  <h3 className="text-xs font-extrabold uppercase tracking-wide text-rose-800 flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-rose-600" />
                    Negatives / Risk Flags ({negatives.length})
                  </h3>
                  {negatives.length === 0 ? (
                    <p className="text-xs text-emerald-700 font-medium">
                      No harmful additives or risky ingredients flagged!
                    </p>
                  ) : (
                    <ul className="space-y-1.5">
                      {negatives.map((neg, idx) => (
                        <li key={idx} className="text-xs text-rose-950">
                          <strong>
                            {neg.ingredient} ({neg.severity}):
                          </strong>{' '}
                          {neg.explanation}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              {/* Similar & Cost-Effective Recommendations (±15% Price) */}
              {recs.length > 0 && (
                <div className="rounded-xl bg-slate-50 border border-emerald-200/80 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-extrabold uppercase tracking-wide text-emerald-800 flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-emerald-600" />
                      Recommended Similar &amp; Cost-Effective Products (Within ±15% Price)
                    </h3>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {recs.map((rec) => (
                      <div
                        key={rec.id}
                        className="rounded-xl bg-white border border-slate-200 p-3 flex flex-col justify-between gap-2.5"
                      >
                        <div className="flex items-start gap-2.5">
                          {rec.image && (
                            <img
                              src={rec.image}
                              alt={rec.name}
                              className="w-12 h-12 object-contain shrink-0"
                            />
                          )}
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-900 line-clamp-2">
                              {rec.name}
                            </p>
                            <div className="flex flex-wrap items-center gap-1.5 mt-1">
                              <span className="text-xs font-extrabold text-slate-900">
                                ₹{Math.round(rec.price)}
                              </span>
                              <span className="text-[11px] font-semibold text-emerald-700">
                                ({rec.price_diff_pct >= 0 ? '+' : ''}
                                {rec.price_diff_pct}%)
                              </span>
                              <span className="text-[10px] font-bold bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded-full">
                                Score {rec.health_score}/100
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => handleSwapWithRecommended(item, rec)}
                            className="btn-secondary flex-1 text-[11px] py-1.5"
                          >
                            Swap
                            <ArrowRight className="w-3 h-3" />
                          </button>
                          {rec.storeUrl && (
                            <a
                              href={rec.storeUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              title={`Open on ${rec.store}`}
                              className="p-1 hover:scale-110 transition"
                            >
                              <StoreIcon store={rec.store} />
                            </a>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
