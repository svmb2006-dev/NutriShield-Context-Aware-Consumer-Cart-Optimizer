import React from 'react'
import { X, ShoppingCart, Sparkles, AlertCircle, CheckCircle2, ArrowRight } from 'lucide-react'
import { RiskBadge, SeverityPill, ClaimVerdictBadge } from './RiskBadge'

export default function ProductDetailModal({ product, onClose, onAddToCart }) {
  if (!product) return null

  const { analysis, claims_analysis, alternatives = [] } = product

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl max-w-3xl w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-emerald-100"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="sticky top-0 bg-white/95 backdrop-blur border-b border-emerald-100 px-6 py-4 flex items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <span className="text-xs font-semibold uppercase tracking-wide text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full">
                {product.category}
              </span>
              <span className="text-xs text-slate-500">{product.brand} · {product.unit_size}</span>
            </div>
            <h2 className="text-xl font-bold text-slate-900">{product.name}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-slate-100 text-slate-500"
            aria-label="Close details"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {/* Score & Price Bar */}
          <div className="flex flex-wrap items-center justify-between gap-4 bg-emerald-50/60 border border-emerald-100 rounded-xl p-4">
            <div className="space-y-1">
              <p className="text-xs font-medium text-slate-500">Personalized Risk Assessment</p>
              <div className="flex items-center gap-3">
                <RiskBadge level={analysis.risk_level} score={analysis.health_score} size="lg" />
                <span className="text-sm text-slate-600">{analysis.summary}</span>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-2xl font-extrabold text-slate-900">
                ${Number(product.price).toFixed(2)}
              </span>
              <button
                type="button"
                onClick={() => onAddToCart(product)}
                className="btn-primary"
              >
                <ShoppingCart className="w-4 h-4" />
                Add to Cart
              </button>
            </div>
          </div>

          {/* Nutrition Snapshot */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            {[
              { label: 'Calories', val: `${product.calories} kcal` },
              { label: 'Sugar', val: `${product.sugar_g} g` },
              { label: 'Sodium', val: `${product.sodium_mg} mg` },
              { label: 'Sat. Fat', val: `${product.saturated_fat_g} g` },
              { label: 'Protein / Fiber', val: `${product.protein_g}g / ${product.fiber_g}g` },
            ].map((item) => (
              <div key={item.label} className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-2.5 text-center">
                <p className="text-[11px] font-medium text-slate-500">{item.label}</p>
                <p className="text-sm font-bold text-slate-800 mt-0.5">{item.val}</p>
              </div>
            ))}
          </div>

          {/* Full Ingredients */}
          <div>
            <h3 className="text-sm font-bold text-slate-900 mb-1.5">Ingredients List</h3>
            <p className="text-sm text-slate-600 bg-slate-50 rounded-xl p-3.5 border border-slate-200/70 leading-relaxed">
              {product.ingredients_text}
            </p>
          </div>

          {/* Flagged Ingredients */}
          <div>
            <h3 className="text-sm font-bold text-slate-900 mb-2 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-emerald-600" />
              Flagged Ingredients ({analysis.flagged_ingredients.length})
            </h3>
            {analysis.flagged_ingredients.length === 0 ? (
              <div className="flex items-center gap-2 text-sm text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl p-3.5">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                No risky ingredients or allergens flagged for your active health profile.
              </div>
            ) : (
              <div className="space-y-2.5">
                {analysis.flagged_ingredients.map((flag, idx) => (
                  <div
                    key={`${flag.ingredient}-${idx}`}
                    className="rounded-xl border border-slate-200 p-3.5 bg-white"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                      <span className="font-semibold text-sm text-slate-900 capitalize">
                        {flag.ingredient}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] px-2 py-0.5 rounded bg-slate-100 text-slate-600 font-medium">
                          {flag.category}
                        </span>
                        <SeverityPill severity={flag.severity} />
                      </div>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">{flag.explanation}</p>
                    {flag.triggered_by?.length > 0 && (
                      <p className="text-[11px] text-rose-700 font-medium mt-1.5">
                        Profile trigger: {flag.triggered_by.join(', ')}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Misleading Marketing Claims */}
          {claims_analysis && claims_analysis.claims.length > 0 && (
            <div>
              <h3 className="text-sm font-bold text-slate-900 mb-2">
                Marketing Claims Verification
              </h3>
              <div className="space-y-2">
                {claims_analysis.claims.map((c, idx) => (
                  <div
                    key={`${c.claim}-${idx}`}
                    className="rounded-xl border border-slate-200 p-3.5 bg-slate-50/60"
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="font-semibold text-sm text-slate-900">"{c.claim}"</span>
                      <ClaimVerdictBadge status={c.status} />
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">{c.explanation}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Affordable Healthier Alternatives (±15%) */}
          {alternatives.length > 0 && (
            <div>
              <h3 className="text-sm font-bold text-emerald-800 mb-2 flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-emerald-600" />
                Healthier Affordable Alternatives (within ±15% price)
              </h3>
              <div className="space-y-2.5">
                {alternatives.map((alt) => (
                  <div
                    key={alt.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5"
                  >
                    <div>
                      <p className="font-semibold text-sm text-slate-900">
                        {alt.name}{' '}
                        <span className="text-xs font-normal text-slate-500">({alt.brand})</span>
                      </p>
                      <div className="flex flex-wrap items-center gap-2 mt-1">
                        <RiskBadge level={alt.risk_level} score={alt.health_score} />
                        <span className="text-xs font-semibold text-emerald-700">
                          +{alt.score_improvement} health pts
                        </span>
                        <span className="text-xs text-slate-600">
                          ${Number(alt.price).toFixed(2)} ({alt.price_diff_pct >= 0 ? '+' : ''}
                          {alt.price_diff_pct}%)
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onAddToCart(alt)}
                      className="btn-secondary text-xs py-2"
                    >
                      Add Alternative
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
