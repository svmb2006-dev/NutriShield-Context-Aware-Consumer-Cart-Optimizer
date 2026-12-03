import React from 'react'
import { CheckCircle2, AlertTriangle, ShieldAlert, Info } from 'lucide-react'

export function RiskBadge({ level, score, size = 'sm' }) {
  const styles = {
    Safe: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    Caution: 'bg-amber-50 text-amber-700 border-amber-200',
    'High Risk': 'bg-rose-50 text-rose-700 border-rose-200',
  }

  const icons = {
    Safe: <CheckCircle2 className={size === 'lg' ? 'w-4 h-4' : 'w-3.5 h-3.5'} />,
    Caution: <AlertTriangle className={size === 'lg' ? 'w-4 h-4' : 'w-3.5 h-3.5'} />,
    'High Risk': <ShieldAlert className={size === 'lg' ? 'w-4 h-4' : 'w-3.5 h-3.5'} />,
  }

  const cls = styles[level] || styles.Caution
  const pad = size === 'lg' ? 'px-3 py-1 text-sm' : 'px-2.5 py-0.5 text-xs'

  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border font-semibold ${cls} ${pad}`}>
      {icons[level] || <Info className="w-3.5 h-3.5" />}
      <span>{level}</span>
      {typeof score === 'number' && <span className="opacity-75">({score}/100)</span>}
    </span>
  )
}

export function SeverityPill({ severity }) {
  const map = {
    Critical: 'bg-rose-600 text-white',
    High: 'bg-rose-100 text-rose-800 border border-rose-200',
    Moderate: 'bg-amber-100 text-amber-800 border border-amber-200',
    Low: 'bg-slate-100 text-slate-700 border border-slate-200',
  }
  return (
    <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold ${map[severity] || map.Low}`}>
      {severity}
    </span>
  )
}

export function ClaimVerdictBadge({ status }) {
  const map = {
    Misleading: 'bg-rose-50 text-rose-700 border-rose-200',
    Questionable: 'bg-amber-50 text-amber-700 border-amber-200',
    Verified: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  }
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${map[status] || map.Questionable}`}>
      {status}
    </span>
  )
}
