import React, { useState, useMemo } from 'react'
import {
  Search,
  Mic,
  MicOff,
  ExternalLink,
  X,
  Utensils,
  Sparkles,
  ShoppingCart,
  Star,
  Check,
  SlidersHorizontal,
  ArrowUpDown,
} from 'lucide-react'
import { useApp } from '../context/AppContext'
import { CATEGORY_TREE, STORE_PRODUCTS } from '../data/storeCatalog'

export default function HomePage() {
  const { showToast, addStoreProductToCart } = useApp()
  const [query, setQuery] = useState('')
  const [listening, setListening] = useState(false)
  const [mainCategory, setMainCategory] = useState('Food')
  const [subcategory, setSubcategory] = useState('All')
  const [platformFilter, setPlatformFilter] = useState('All')
  const [priceFilter, setPriceFilter] = useState('all')
  const [discountFilter, setDiscountFilter] = useState(0)
  const [sortBy, setSortBy] = useState('relevance')
  const [selectedProduct, setSelectedProduct] = useState(null)

  const handleCategoryChange = (cat) => {
    setMainCategory(cat)
    setSubcategory('All')
  }

  const handleHeroSearch = (e) => {
    e.preventDefault()
  }

  const handleVoiceSearch = () => {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition
    if (!SpeechRecognition) {
      showToast('Voice search is not supported in this browser.', 'error')
      return
    }
    const recognition = new SpeechRecognition()
    recognition.lang = 'en-US'
    recognition.interimResults = false
    recognition.maxAlternatives = 1

    setListening(true)
    recognition.onresult = (event) => {
      const spoken = event.results?.[0]?.[0]?.transcript || ''
      if (spoken) setQuery(spoken)
    }
    recognition.onerror = () => {
      setListening(false)
      showToast('Could not capture voice. Please check microphone permission.', 'error')
    }
    recognition.onend = () => setListening(false)
    recognition.start()
  }

  const getDiscountPct = (price, mrp) => {
    if (!mrp || mrp <= price) return 0
    return Math.round(((mrp - price) / mrp) * 100)
  }

  const filteredProducts = useMemo(() => {
    const q = query.trim().toLowerCase()
    const list = STORE_PRODUCTS.filter((p) => {
      if (p.mainCategory !== mainCategory) return false
      if (subcategory !== 'All' && p.subcategory !== subcategory) return false
      if (platformFilter !== 'All' && p.store !== platformFilter) return false

      if (priceFilter === 'under200' && p.price >= 200) return false
      if (priceFilter === 'under350' && p.price >= 350) return false
      if (priceFilter === 'under500' && p.price >= 500) return false
      if (priceFilter === '500plus' && p.price < 500) return false

      const off = getDiscountPct(p.price, p.mrp)
      if (discountFilter > 0 && off < discountFilter) return false

      if (q) {
        const hay = `${p.name} ${p.brand} ${p.subcategory} ${p.store} ${p.ingredients}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })

    const sorted = [...list]
    if (sortBy === 'price_asc') {
      sorted.sort((a, b) => a.price - b.price)
    } else if (sortBy === 'price_desc') {
      sorted.sort((a, b) => b.price - a.price)
    } else if (sortBy === 'rating_desc') {
      sorted.sort((a, b) => (b.rating || 0) - (a.rating || 0))
    } else if (sortBy === 'discount_desc') {
      sorted.sort((a, b) => getDiscountPct(b.price, b.mrp) - getDiscountPct(a.price, a.mrp))
    }
    return sorted
  }, [mainCategory, subcategory, platformFilter, priceFilter, discountFilter, sortBy, query])

  const subcategories = CATEGORY_TREE[mainCategory] || ['All']

  const hasActiveFilters =
    platformFilter !== 'All' || priceFilter !== 'all' || discountFilter > 0 || sortBy !== 'relevance'

  const resetFilters = () => {
    setPlatformFilter('All')
    setPriceFilter('all')
    setDiscountFilter(0)
    setSortBy('relevance')
  }

  const renderStoreIcon = (store) => {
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

  return (
    <div className="p-0 -mt-2 space-y-6">
      {/* ==================== SEARCH BAR WITH MICROPHONE ==================== */}
      <section className="p-0">
        <div className="max-w-3xl mx-auto text-center space-y-2 p-0">
          <form
            onSubmit={handleHeroSearch}
            className="max-w-2xl mx-auto flex flex-col sm:flex-row gap-2 bg-white border border-emerald-200 p-1.5 rounded-2xl shadow-sm"
          >
            <div className="relative flex-1 flex items-center">
              <Search className="w-5 h-5 text-slate-400 ml-3 shrink-0" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search Food or Cosmetics from Amazon & Flipkart..."
                className="w-full px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:outline-none bg-transparent"
              />
              <button
                type="button"
                onClick={handleVoiceSearch}
                title="Search by voice"
                aria-label="Search by voice"
                className={`mr-1 p-2 rounded-xl transition shrink-0 ${
                  listening
                    ? 'bg-rose-100 text-rose-600 animate-pulse'
                    : 'text-slate-500 hover:bg-emerald-50 hover:text-emerald-700'
                }`}
              >
                {listening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
              </button>
            </div>
            <button
              type="submit"
              className="rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm px-6 py-2.5 transition shrink-0"
            >
              Search
            </button>
          </form>

          {listening && (
            <p className="text-xs font-semibold text-emerald-700 animate-pulse">
              Listening...
            </p>
          )}
        </div>
      </section>

      {/* ==================== 2 MAIN CATEGORIES: FOOD & COSMETICS + SUBCATEGORIES ==================== */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => handleCategoryChange('Food')}
            className={`inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold transition ${
              mainCategory === 'Food'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'bg-white text-slate-700 border border-slate-200 hover:bg-emerald-50'
            }`}
          >
            <Utensils className="w-4 h-4" />
            Food (Packed Food Items)
          </button>

          <button
            type="button"
            onClick={() => handleCategoryChange('Cosmetics')}
            className={`inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold transition ${
              mainCategory === 'Cosmetics'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'bg-white text-slate-700 border border-slate-200 hover:bg-emerald-50'
            }`}
          >
            <Sparkles className="w-4 h-4" />
            Cosmetics
          </button>
        </div>

        {/* Subcategories */}
        <div className="flex flex-wrap gap-2">
          {subcategories.map((sub) => (
            <button
              key={sub}
              type="button"
              onClick={() => setSubcategory(sub)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition ${
                subcategory === sub
                  ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-emerald-50'
              }`}
            >
              {sub}
            </button>
          ))}
        </div>

        {/* Filters (Platform, Price, Discount) & Sort Bar */}
        <div className="bg-white border border-emerald-100 rounded-2xl p-3.5 shadow-xs flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 mr-1">
              <SlidersHorizontal className="w-3.5 h-3.5 text-emerald-600" />
              Filters:
            </span>

            {/* Platform Filter */}
            <select
              aria-label="Filter by Platform"
              value={platformFilter}
              onChange={(e) => setPlatformFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer"
            >
              <option value="All">Platform: All</option>
              <option value="Amazon">Amazon</option>
              <option value="Flipkart">Flipkart</option>
            </select>

            {/* Price Filter */}
            <select
              aria-label="Filter by Price"
              value={priceFilter}
              onChange={(e) => setPriceFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer"
            >
              <option value="all">Price: Any</option>
              <option value="under200">Under ₹200</option>
              <option value="under350">Under ₹350</option>
              <option value="under500">Under ₹500</option>
              <option value="500plus">₹500 &amp; Above</option>
            </select>

            {/* Discount Filter */}
            <select
              aria-label="Filter by Discount"
              value={discountFilter}
              onChange={(e) => setDiscountFilter(Number(e.target.value))}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer"
            >
              <option value={0}>Discount: Any</option>
              <option value={10}>10% off or more</option>
              <option value={20}>20% off or more</option>
              <option value={30}>30% off or more</option>
              <option value={50}>50% off or more</option>
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="text-xs font-bold text-rose-600 hover:text-rose-700 px-2 py-1"
              >
                Reset
              </button>
            )}
          </div>

          {/* Sort By & Count */}
          <div className="flex items-center gap-2.5">
            <span className="text-xs text-slate-500 font-medium">
              {filteredProducts.length} item{filteredProducts.length === 1 ? '' : 's'}
            </span>
            <div className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50/60 px-2.5 py-1.5">
              <ArrowUpDown className="w-3.5 h-3.5 text-emerald-700" />
              <select
                aria-label="Sort products"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="bg-transparent text-xs font-bold text-emerald-900 focus:outline-none cursor-pointer"
              >
                <option value="relevance">Sort: Relevance</option>
                <option value="price_asc">Price: Low to High</option>
                <option value="price_desc">Price: High to Low</option>
                <option value="rating_desc">Rating: High to Low</option>
                <option value="discount_desc">Discount: High to Low</option>
              </select>
            </div>
          </div>
        </div>
      </section>

      {/* ==================== AMAZON & FLIPKART PRODUCTS GRID ==================== */}
      {filteredProducts.length === 0 ? (
        <div className="card p-10 text-center text-sm text-slate-500">
          No matching products found.
        </div>
      ) : (
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {filteredProducts.map((product) => {
            const off = getDiscountPct(product.price, product.mrp)
            return (
              <div
                key={product.id}
                className="card overflow-hidden flex flex-col justify-between hover:border-emerald-300 hover:shadow-md transition"
              >
                <div>
                  {/* Product Photo */}
                  <div
                    className="relative bg-white p-3 border-b border-slate-100 cursor-pointer"
                    onClick={() => setSelectedProduct(product)}
                  >
                    <img
                      src={product.image}
                      alt={product.name}
                      className="w-full h-44 object-contain"
                    />
                  </div>

                  <div className="p-4 space-y-1.5">
                    <span className="text-[11px] font-semibold text-emerald-700">
                      {product.subcategory}
                    </span>
                    <h3
                      onClick={() => setSelectedProduct(product)}
                      className="font-bold text-slate-900 text-sm leading-snug cursor-pointer hover:text-emerald-700 line-clamp-2"
                    >
                      {product.name}
                    </h3>

                    {/* Star Rating & Reviews */}
                    <div className="flex items-center gap-1.5 pt-0.5">
                      <span className="inline-flex items-center gap-0.5 rounded bg-emerald-600 text-white px-1.5 py-0.5 text-[11px] font-bold">
                        {product.rating}
                        <Star className="w-2.5 h-2.5 fill-current" />
                      </span>
                      <span className="text-[11px] text-slate-500">({product.reviews})</span>
                    </div>

                    {/* Amazon / Flipkart Price Row */}
                    <div className="flex items-baseline gap-2 pt-1">
                      <span className="text-lg font-extrabold text-slate-900">
                        ₹{product.price}
                      </span>
                      {product.mrp && (
                        <span className="text-xs text-slate-400 line-through">
                          ₹{product.mrp}
                        </span>
                      )}
                      {off > 0 && (
                        <span className="text-xs font-bold text-emerald-700">{off}% off</span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="px-4 pb-4 flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setSelectedProduct(product)}
                    className="btn-outline flex-1 text-xs py-2"
                  >
                    Details
                  </button>
                  <a
                    href={product.storeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={`Open on ${product.store}`}
                    aria-label={`Open on ${product.store}`}
                    className="inline-flex items-center justify-center p-1 hover:scale-110 transition shrink-0"
                  >
                    {renderStoreIcon(product.store)}
                  </a>
                </div>
              </div>
            )
          })}
        </section>
      )}

      {/* ==================== AMAZON / FLIPKART STYLE PRODUCT DETAIL MODAL ==================== */}
      {selectedProduct && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 backdrop-blur-xs p-4"
          onClick={() => setSelectedProduct(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-4xl w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-emerald-100"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Top Bar */}
            <div className="sticky top-0 z-10 bg-white/95 backdrop-blur border-b border-slate-100 px-6 py-3.5 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500">
                {selectedProduct.mainCategory} &rsaquo; {selectedProduct.subcategory} &rsaquo;{' '}
                <span className="text-slate-900">{selectedProduct.brand}</span>
              </span>
              <button
                type="button"
                onClick={() => setSelectedProduct(null)}
                className="p-1.5 rounded-full hover:bg-slate-100 text-slate-600"
                aria-label="Close product detail"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* 2-Column Amazon / Flipkart Product Layout */}
            <div className="p-6 grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
              {/* Left Column: Product Photo & Store CTA */}
              <div className="md:col-span-5 space-y-4">
                <div className="relative rounded-2xl border border-slate-200 bg-white p-6 flex items-center justify-center">
                  <img
                    src={selectedProduct.image}
                    alt={selectedProduct.name}
                    className="w-full max-h-72 object-contain"
                  />
                </div>

                <div className="flex items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => addStoreProductToCart(selectedProduct)}
                    className="btn-primary flex-1 py-2.5 text-sm"
                  >
                    <ShoppingCart className="w-4 h-4" />
                    Add to Cart
                  </button>
                  <a
                    href={selectedProduct.storeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={`Buy on ${selectedProduct.store}`}
                    aria-label={`Buy on ${selectedProduct.store}`}
                    className="inline-flex items-center justify-center p-1.5 hover:scale-110 transition"
                  >
                    {renderStoreIcon(selectedProduct.store)}
                  </a>
                </div>
              </div>

              {/* Right Column: Title, Ratings, Price, Highlights, Specifications & Ingredients */}
              <div className="md:col-span-7 space-y-4">
                <div>
                  <a
                    href={selectedProduct.storeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-bold text-emerald-700 hover:underline"
                  >
                    Visit the {selectedProduct.brand} Store
                  </a>
                  <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 mt-1 leading-snug">
                    {selectedProduct.name}
                  </h2>

                  {/* Rating & Reviews */}
                  <div className="flex flex-wrap items-center gap-2.5 mt-2">
                    <span className="inline-flex items-center gap-1 rounded-md bg-emerald-600 text-white px-2 py-0.5 text-xs font-bold">
                      {selectedProduct.rating}
                      <Star className="w-3 h-3 fill-current" />
                    </span>
                    <span className="text-xs font-medium text-slate-600">
                      {selectedProduct.reviews} ratings &amp; reviews
                    </span>
                    <span className="text-xs font-semibold text-emerald-700">
                      · In Stock
                    </span>
                  </div>
                </div>

                {/* Price Block */}
                <div className="border-y border-slate-200 py-3.5 space-y-1">
                  <div className="flex items-baseline gap-2.5">
                    <span className="text-3xl font-extrabold text-slate-900">
                      ₹{selectedProduct.price}
                    </span>
                    {selectedProduct.mrp && (
                      <span className="text-sm text-slate-400 line-through">
                        M.R.P.: ₹{selectedProduct.mrp}
                      </span>
                    )}
                    {getDiscountPct(selectedProduct.price, selectedProduct.mrp) > 0 && (
                      <span className="text-sm font-extrabold text-emerald-700">
                        ({getDiscountPct(selectedProduct.price, selectedProduct.mrp)}% off)
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500">
                    Inclusive of all taxes · FREE delivery via {selectedProduct.store}
                  </p>
                </div>

                {/* Specifications Table */}
                <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 rounded-xl p-3 border border-slate-200/70">
                  <div>
                    <span className="text-slate-500">Brand:</span>{' '}
                    <strong className="text-slate-900">{selectedProduct.brand}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Net Quantity:</span>{' '}
                    <strong className="text-slate-900">{selectedProduct.netQty}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Category:</span>{' '}
                    <strong className="text-slate-900">{selectedProduct.subcategory}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Store:</span>{' '}
                    <strong className="text-slate-900">{selectedProduct.store}</strong>
                  </div>
                </div>

                {/* About this item */}
                {selectedProduct.highlights?.length > 0 && (
                  <div>
                    <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-700 mb-2">
                      About this item
                    </h3>
                    <ul className="space-y-1.5">
                      {selectedProduct.highlights.map((h, i) => (
                        <li key={i} className="flex items-start gap-2 text-xs text-slate-700">
                          <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                          <span>{h}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Ingredients */}
                <div>
                  <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-700 mb-1.5">
                    Ingredients
                  </h3>
                  <p className="text-xs text-slate-700 bg-slate-50 border border-slate-200/80 rounded-xl p-3 leading-relaxed">
                    {selectedProduct.ingredients}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
