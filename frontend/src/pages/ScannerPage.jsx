import React, { useEffect, useState } from 'react'
import Tesseract from 'tesseract.js'
import {
  ScanLine,
  Upload,
  FileText,
  Sparkles,
  AlertCircle,
  CheckCircle2,
  Loader2,
  History,
  Image as ImageIcon,
} from 'lucide-react'
import { useApp } from '../context/AppContext'
import { api } from '../api/client'
import { RiskBadge, SeverityPill, ClaimVerdictBadge } from '../components/RiskBadge'

const COMMON_CLAIMS = [
  'No Added Sugar',
  '100% Natural',
  'Heart Healthy',
  'Whole Grain',
  'Low Fat',
  'High Protein',
  'Immunity Boost',
  'Zero Trans Fat',
  'Kid Friendly',
]

const SAMPLE_TEXT_PRESETS = [
  {
    name: 'VitalBoost Berry Drink',
    ingredients:
      'Carbonated Water, High Fructose Corn Syrup, Maltodextrin, Citric Acid, Red 40, Sodium Benzoate, Artificial Berry Flavor, Acesulfame Potassium, Ascorbic Acid (Vitamin C)',
    claims: ['100% Natural', 'Immunity Boost', 'No Added Sugar'],
    sugar_g: 24,
    sodium_mg: 95,
    saturated_fat_g: 0,
    protein_g: 0,
    fiber_g: 0,
  },
  {
    name: 'GoldenCrunch Multigrain Biscuits',
    ingredients:
      'Refined Wheat Flour (Maida), Palm Oil, Sugar, Invert Syrup, Whole Wheat Flour (8%), Partially Hydrogenated Vegetable Oil, Raising Agents, Salt, Caramel Color, Artificial Butter Flavor',
    claims: ['Whole Grain', 'Heart Healthy', 'Zero Trans Fat'],
    sugar_g: 14,
    sodium_mg: 420,
    saturated_fat_g: 6.5,
    protein_g: 3,
    fiber_g: 1.2,
  },
  {
    name: 'PureHarvest Rolled Oats',
    ingredients: '100% Whole Grain Rolled Oats',
    claims: ['Whole Grain', 'Heart Healthy', '100% Natural'],
    sugar_g: 1,
    sodium_mg: 5,
    saturated_fat_g: 0.5,
    protein_g: 6,
    fiber_g: 5,
  },
]

export default function ScannerPage() {
  const { activeProfile, showToast } = useApp()
  const [productName, setProductName] = useState('')
  const [ingredientsText, setIngredientsText] = useState('')
  const [selectedClaims, setSelectedClaims] = useState([])
  const [customClaim, setCustomClaim] = useState('')
  const [nutrition, setNutrition] = useState({
    sugar_g: 12,
    sodium_mg: 300,
    saturated_fat_g: 3,
    protein_g: 4,
    fiber_g: 2,
  })

  // OCR state
  const [previewUrl, setPreviewUrl] = useState(null)
  const [ocrRunning, setOcrRunning] = useState(false)
  const [ocrStatus, setOcrStatus] = useState('')
  const [ocrEngine, setOcrEngine] = useState('')
  const [sampleLabels, setSampleLabels] = useState([])

  // Results & history
  const [analyzing, setAnalyzing] = useState(false)
  const [result, setResult] = useState(null)
  const [scans, setScans] = useState([])

  useEffect(() => {
    api
      .getScans(activeProfile?.id)
      .then((res) => setScans(res.scans || []))
      .catch(() => {})
    api
      .getSampleLabels()
      .then((res) => setSampleLabels(res.labels || []))
      .catch(() => {})
  }, [activeProfile?.id])

  const toggleClaim = (claim) => {
    setSelectedClaims((prev) =>
      prev.includes(claim) ? prev.filter((c) => c !== claim) : [...prev, claim]
    )
  }

  const addCustomClaim = () => {
    const trimmed = customClaim.trim()
    if (trimmed && !selectedClaims.includes(trimmed)) {
      setSelectedClaims((prev) => [...prev, trimmed])
      setCustomClaim('')
    }
  }

  const applyPreset = (preset) => {
    setProductName(preset.name)
    setIngredientsText(preset.ingredients)
    setSelectedClaims(preset.claims)
    setNutrition({
      sugar_g: preset.sugar_g,
      sodium_mg: preset.sodium_mg,
      saturated_fat_g: preset.saturated_fat_g,
      protein_g: preset.protein_g,
      fiber_g: preset.fiber_g,
    })
    setResult(null)
  }

  const runOcrOnFile = async (file) => {
    setPreviewUrl(URL.createObjectURL(file))
    setOcrRunning(true)
    setOcrStatus('Running Module 3 OCR Pipeline (preprocessing & text extraction)...')
    setOcrEngine('')

    try {
      // 1. Send image to Module 3 OCR Pipeline (preprocesses image + runs pytesseract if available)
      let pipelineRes = await api.runOcrPipeline(file, {
        product_name: productName || file.name.replace(/\.[^.]+$/, ''),
        profile_id: activeProfile?.id,
        marketing_claims: selectedClaims,
      })

      // 2. If native tesseract.exe isn't installed, run Tesseract.js on the server-preprocessed image
      if (pipelineRes.fallback_required) {
        setOcrStatus('Running Tesseract OCR (WebAssembly on preprocessed label)...')
        const ocrInput = pipelineRes.preprocessed_image_b64
          ? `data:image/png;base64,${pipelineRes.preprocessed_image_b64}`
          : file
        const { data } = await Tesseract.recognize(ocrInput, 'eng', {
          logger: (m) => {
            if (m.status === 'recognizing text') {
              setOcrStatus(`Tesseract OCR recognizing text (${Math.round(m.progress * 100)}%)...`)
            }
          },
        })
        const cleaned = (data.text || '').replace(/\s+/g, ' ').trim()
        if (!cleaned) {
          throw new Error('Could not detect readable text in this image. Try a clearer photo.')
        }

        // Complete Module 3 OCR Pipeline on backend (parse -> risk -> claims -> cost -> swaps)
        pipelineRes = await api.completeOcrPipeline({
          ocr_text: cleaned,
          product_name: productName || file.name.replace(/\.[^.]+$/, ''),
          profile_id: activeProfile?.id,
          marketing_claims: selectedClaims,
          engine: 'Tesseract OCR (Tesseract.js + Module 3 Pipeline)',
        })
      }

      const parsed = pipelineRes.parsed || {}
      setIngredientsText(pipelineRes.extracted_ingredients || parsed.ingredients_text || '')
      if (parsed.nutrition && Object.keys(parsed.nutrition).length > 0) {
        setNutrition((prev) => ({ ...prev, ...parsed.nutrition }))
      }
      if (pipelineRes.detected_claims?.length) {
        setSelectedClaims((prev) =>
          Array.from(new Set([...prev, ...pipelineRes.detected_claims]))
        )
      }
      setOcrEngine(pipelineRes.ocr?.engine || 'Module 3 OCR Pipeline')
      setOcrStatus('Module 3 OCR Pipeline complete! Ingredients, nutrition & risk report updated.')
      setResult(pipelineRes)

      const historyRes = await api.getScans(activeProfile?.id)
      setScans(historyRes.scans || [])
      showToast('Module 3 OCR Pipeline analysis complete!')
    } catch (err) {
      setOcrStatus(`OCR error: ${err.message}`)
      showToast(err.message, 'error')
    } finally {
      setOcrRunning(false)
    }
  }

  const handleFileChange = (e) => {
    const file = e.target.files?.[0]
    if (file) runOcrOnFile(file)
  }

  const loadSampleLabelImage = async (label) => {
    try {
      setOcrRunning(true)
      setOcrStatus(`Loading sample label "${label.title}"...`)
      const resp = await fetch(`/api/sample-labels/${label.filename}`)
      const blob = await resp.blob()
      const file = new File([blob], label.filename, { type: 'image/png' })
      setProductName(label.title)
      setSelectedClaims(label.claims || [])
      await runOcrOnFile(file)
    } catch (err) {
      setOcrRunning(false)
      showToast('Failed to load sample label image', 'error')
    }
  }

  const handleAnalyze = async (e) => {
    e.preventDefault()
    if (!ingredientsText.trim()) {
      showToast('Please enter ingredients text or upload a label image first.', 'error')
      return
    }
    setAnalyzing(true)
    try {
      const res = await api.analyzeIngredients({
        product_name: productName || 'Custom Scanned Label',
        ingredients_text: ingredientsText,
        marketing_claims: selectedClaims,
        profile_id: activeProfile?.id,
        source: ocrEngine ? 'ocr' : 'manual',
        nutrition,
      })
      setResult(res)
      const historyRes = await api.getScans(activeProfile?.id)
      setScans(historyRes.scans || [])
      showToast('Ingredient & claim analysis complete!')
    } catch (err) {
      showToast(err.message, 'error')
    } finally {
      setAnalyzing(false)
    }
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
          Ingredient Scanner & Misleading Claim Detector
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Upload a food label photo for <strong>Tesseract OCR</strong> extraction or paste an
          ingredient list to run personalized health risk analysis for{' '}
          <span className="font-semibold text-emerald-700">{activeProfile?.name}</span>.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Input & OCR Panel */}
        <div className="lg:col-span-6 space-y-5">
          {/* Image Upload + OCR Card */}
          <div className="card p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Upload className="w-4 h-4 text-emerald-600" />
                Upload Ingredient Label Image (Tesseract OCR)
              </h2>
              {ocrEngine && (
                <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full">
                  {ocrEngine}
                </span>
              )}
            </div>

            <label className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-emerald-200 bg-emerald-50/40 hover:bg-emerald-50 transition p-6 cursor-pointer text-center">
              <ImageIcon className="w-8 h-8 text-emerald-600 mb-2" />
              <span className="text-sm font-semibold text-slate-800">
                Click to upload food label photo (PNG, JPG, WEBP)
              </span>
              <span className="text-xs text-slate-500 mt-1">
                Extracts ingredient text automatically with Tesseract OCR
              </span>
              <input
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>

            {/* Instant Test Sample Label Images */}
            {sampleLabels.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-slate-600 mb-2">
                  Or test OCR instantly with generated sample food label PNGs:
                </p>
                <div className="flex flex-wrap gap-2">
                  {sampleLabels.map((lbl) => (
                    <button
                      key={lbl.filename}
                      type="button"
                      disabled={ocrRunning}
                      onClick={() => loadSampleLabelImage(lbl)}
                      className="btn-secondary text-xs py-1.5 px-3"
                    >
                      <ScanLine className="w-3.5 h-3.5" />
                      OCR Test: {lbl.title}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {ocrRunning && (
              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-800 bg-emerald-50 rounded-xl px-3.5 py-2.5">
                <Loader2 className="w-4 h-4 animate-spin text-emerald-600" />
                <span>{ocrStatus}</span>
              </div>
            )}

            {!ocrRunning && ocrStatus && (
              <p className="text-xs font-medium text-emerald-700 bg-emerald-50/70 rounded-xl px-3 py-2">
                {ocrStatus}
              </p>
            )}

            {previewUrl && (
              <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-50 p-2">
                <img
                  src={previewUrl}
                  alt="Uploaded nutrition label preview"
                  className="max-h-48 mx-auto object-contain rounded-lg"
                />
              </div>
            )}
          </div>

          {/* Ingredient Text & Marketing Claims Form */}
          <form onSubmit={handleAnalyze} className="card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <FileText className="w-4 h-4 text-emerald-600" />
                Ingredient Text & Marketing Claims
              </h2>
              <div className="flex flex-wrap gap-1.5">
                {SAMPLE_TEXT_PRESETS.map((p) => (
                  <button
                    key={p.name}
                    type="button"
                    onClick={() => applyPreset(p)}
                    className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-emerald-100 text-slate-700 hover:text-emerald-800 transition"
                  >
                    Load: {p.name.split(' ')[0]}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Product Name (Optional)
              </label>
              <input
                type="text"
                value={productName}
                onChange={(e) => setProductName(e.target.value)}
                placeholder="e.g., Berry Blast Energy Drink"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Ingredients List *
              </label>
              <textarea
                rows={4}
                value={ingredientsText}
                onChange={(e) => setIngredientsText(e.target.value)}
                placeholder="Paste ingredients separated by commas (or upload an image above to fill via OCR)..."
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                required
              />
            </div>

            {/* Optional Nutrition Facts for stronger claim verification */}
            <div>
              <p className="text-xs font-semibold text-slate-700 mb-1.5">
                Nutrition Per Serving (Optional — improves claim accuracy)
              </p>
              <div className="grid grid-cols-5 gap-2">
                {[
                  ['sugar_g', 'Sugar (g)'],
                  ['sodium_mg', 'Sodium (mg)'],
                  ['saturated_fat_g', 'Sat Fat (g)'],
                  ['protein_g', 'Protein (g)'],
                  ['fiber_g', 'Fiber (g)'],
                ].map(([key, lbl]) => (
                  <div key={key}>
                    <span className="block text-[10px] text-slate-500 mb-0.5">{lbl}</span>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      value={nutrition[key]}
                      onChange={(e) =>
                        setNutrition({ ...nutrition, [key]: Number(e.target.value) })
                      }
                      className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs font-semibold"
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* Marketing Claims Selector */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Front-of-Pack Marketing Claims to Verify
              </label>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {COMMON_CLAIMS.map((claim) => {
                  const active = selectedClaims.includes(claim)
                  return (
                    <button
                      key={claim}
                      type="button"
                      onClick={() => toggleClaim(claim)}
                      className={`px-2.5 py-1 rounded-full text-xs font-medium border transition ${
                        active
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-white text-slate-700 border-slate-200 hover:border-emerald-300'
                      }`}
                    >
                      {active ? '✓ ' : '+ '}
                      {claim}
                    </button>
                  )
                })}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={customClaim}
                  onChange={(e) => setCustomClaim(e.target.value)}
                  placeholder="Add custom claim (e.g., Cholesterol Free)"
                  className="flex-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={addCustomClaim}
                  className="btn-outline text-xs py-1.5 px-3"
                >
                  Add
                </button>
              </div>
            </div>

            <button type="submit" disabled={analyzing} className="btn-primary w-full py-3">
              <Sparkles className="w-4 h-4" />
              {analyzing ? 'Analyzing Ingredients & Claims...' : 'Run Health Risk & Claim Analysis'}
            </button>
          </form>
        </div>

        {/* Right: Analysis Results & Scan History */}
        <div className="lg:col-span-6 space-y-5">
          {!result ? (
            <div className="card p-10 text-center space-y-3 border-dashed">
              <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
                <ScanLine className="w-6 h-6" />
              </div>
              <h3 className="font-bold text-slate-900">Ready to Analyze</h3>
              <p className="text-sm text-slate-600 max-w-md mx-auto">
                Upload a food label image, click one of the OCR test buttons, or load a sample
                preset on the left to see detailed ingredient explanations and marketing claim
                verdicts.
              </p>
            </div>
          ) : (
            <div className="card p-6 space-y-5">
              {/* Overall Score Header */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">
                    Analysis Report · {result.profile_name}
                  </p>
                  <h2 className="text-xl font-bold text-slate-900 mt-0.5">
                    {result.product_name}
                  </h2>
                </div>
                <RiskBadge
                  level={result.analysis.risk_level}
                  score={result.analysis.health_score}
                  size="lg"
                />
              </div>

              <p className="text-sm text-slate-700 bg-emerald-50/60 border border-emerald-100 rounded-xl p-3.5">
                {result.analysis.summary}
              </p>

              {/* Flagged Ingredients with Clear Explanations */}
              <div>
                <h3 className="text-sm font-bold text-slate-900 mb-2.5 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-emerald-600" />
                  Flagged Ingredients ({result.analysis.flagged_ingredients.length})
                </h3>
                {result.analysis.flagged_ingredients.length === 0 ? (
                  <div className="flex items-center gap-2 text-sm text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl p-3.5">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    No risky ingredients detected for your active health profile.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {result.analysis.flagged_ingredients.map((flag, idx) => (
                      <div
                        key={`${flag.ingredient}-${idx}`}
                        className="rounded-xl border border-slate-200 p-3.5 bg-white"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                          <span className="font-bold text-sm text-slate-900 capitalize">
                            {flag.ingredient}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <span className="text-[11px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded font-medium">
                              {flag.category}
                            </span>
                            <SeverityPill severity={flag.severity} />
                          </div>
                        </div>
                        <p className="text-xs text-slate-600 leading-relaxed">
                          {flag.explanation}
                        </p>
                        {flag.triggered_by?.length > 0 && (
                          <p className="text-[11px] font-semibold text-rose-700 mt-1.5">
                            Triggered by your profile: {flag.triggered_by.join(', ')}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Marketing Claims Verdicts */}
              <div>
                <h3 className="text-sm font-bold text-slate-900 mb-2.5">
                  Misleading Marketing Claims Detection (
                  {result.claims_analysis.misleading_count} misleading)
                </h3>
                {result.claims_analysis.claims.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    No marketing claims were selected for verification.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {result.claims_analysis.claims.map((c, idx) => (
                      <div
                        key={`${c.claim}-${idx}`}
                        className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5"
                      >
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="font-semibold text-sm text-slate-900">
                            "{c.claim}"
                          </span>
                          <ClaimVerdictBadge status={c.status} />
                        </div>
                        <p className="text-xs text-slate-600 leading-relaxed">{c.explanation}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Recent Scan History */}
          {scans.length > 0 && (
            <div className="card p-5 space-y-3">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <History className="w-4 h-4 text-emerald-600" />
                Recent Scans (Saved in SQLite)
              </h3>
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {scans.map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 truncate">
                        {s.product_name}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {s.source === 'ocr' ? 'OCR Scan' : 'Text Input'} · {s.flagged_count} flagged
                        · {s.misleading_claims_count} misleading claims
                      </p>
                    </div>
                    <RiskBadge level={s.risk_level} score={s.health_score} />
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
