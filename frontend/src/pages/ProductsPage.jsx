import React from 'react'
import { ShoppingBag } from 'lucide-react'

export default function ProductsPage() {
  return (
    <div className="card p-12 text-center space-y-3">
      <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
        <ShoppingBag className="w-6 h-6" />
      </div>
      <h2 className="text-lg font-bold text-slate-900">Categories</h2>
      <p className="text-sm text-slate-500">No categories available.</p>
    </div>
  )
}
