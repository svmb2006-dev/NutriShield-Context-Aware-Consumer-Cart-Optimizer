import React from 'react'
import { Routes, Route } from 'react-router-dom'
import Navbar from './components/Navbar'
import HomePage from './pages/HomePage'
import ProfilePage from './pages/ProfilePage'
import CartOptimizerPage from './pages/CartOptimizerPage'
import { useApp } from './context/AppContext'
import { AlertTriangle, CheckCircle2, XCircle } from 'lucide-react'

export default function App() {
  const { backendError, toast, loadProfiles } = useApp()

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />

      {backendError && (
        <div className="bg-amber-50 border-b border-amber-200 px-4 py-3">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2 text-sm text-amber-900">
            <span className="flex items-center gap-2 font-medium">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              Backend API unavailable: {backendError} Make sure the Flask server is running on port 5000.
            </span>
            <button onClick={loadProfiles} className="btn-outline text-xs py-1.5">
              Retry Connection
            </button>
          </div>
        </div>
      )}

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/cart" element={<CartOptimizerPage />} />
        </Routes>
      </main>

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 animate-bounce">
          <div
            className={`flex items-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold shadow-lg border ${
              toast.type === 'error'
                ? 'bg-rose-600 text-white border-rose-700'
                : 'bg-emerald-700 text-white border-emerald-800'
            }`}
          >
            {toast.type === 'error' ? (
              <XCircle className="w-4 h-4 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            )}
            <span>{toast.message}</span>
          </div>
        </div>
      )}
    </div>
  )
}
