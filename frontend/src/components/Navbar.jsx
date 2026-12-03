import React, { useState } from 'react'
import { NavLink, Link } from 'react-router-dom'
import {
  ShieldCheck,
  Home,
  ShoppingCart,
  Menu,
  X,
  UserCheck,
  LogIn,
} from 'lucide-react'
import { useApp } from '../context/AppContext'

const NAV_LINKS = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/profile', label: 'Health Profile', icon: UserCheck },
  { to: '/cart', label: 'Cart', icon: ShoppingCart },
]

export default function Navbar() {
  const { cart, showToast } = useApp()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [authOpen, setAuthOpen] = useState(false)
  const [authTab, setAuthTab] = useState('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [userEmail, setUserEmail] = useState('')

  const handleAuthSubmit = (e) => {
    e.preventDefault()
    if (!email.trim() || !password.trim()) return
    setUserEmail(email.trim())
    setAuthOpen(false)
    setEmail('')
    setPassword('')
    showToast(authTab === 'login' ? 'Signed in successfully' : 'Account created successfully')
  }

  return (
    <>
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-emerald-100 shadow-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex h-16 items-center justify-between gap-4">
            {/* Logo */}
            <Link to="/" className="flex items-center gap-2.5 shrink-0">
              <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-sm">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <span className="text-lg font-extrabold tracking-tight text-slate-900">
                  Nutri<span className="text-emerald-600">Shield</span>
                </span>
                <p className="text-[10px] font-medium text-emerald-700/80 -mt-1 hidden sm:block">
                  Context-Aware Cart Optimizer
                </p>
              </div>
            </Link>

            {/* Desktop Navigation */}
            <nav className="hidden lg:flex items-center gap-1">
              {NAV_LINKS.map(({ to, label, icon: Icon, end }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={end}
                  className={({ isActive }) =>
                    `relative flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-medium transition ${
                      isActive
                        ? 'bg-emerald-50 text-emerald-700 font-semibold'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`
                  }
                >
                  <Icon className="w-4 h-4" />
                  <span>{label}</span>
                  {to === '/cart' && cart.item_count > 0 && (
                    <span className="ml-1 inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-emerald-600 text-white text-[11px] font-bold">
                      {cart.item_count}
                    </span>
                  )}
                </NavLink>
              ))}
            </nav>

            {/* Right Corner: Login / Sign Up */}
            <div className="flex items-center gap-2">
              {userEmail ? (
                <div className="hidden sm:flex items-center gap-2">
                  <span className="text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-xl">
                    {userEmail}
                  </span>
                  <button
                    type="button"
                    onClick={() => setUserEmail('')}
                    className="btn-outline text-xs py-1.5 px-3"
                  >
                    Logout
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setAuthOpen(true)}
                  className="hidden sm:inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-emerald-700 transition"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  Login / Sign Up
                </button>
              )}

              <button
                type="button"
                onClick={() => setMobileOpen((v) => !v)}
                className="lg:hidden p-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50"
                aria-label="Toggle navigation menu"
              >
                {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
            </div>
          </div>
        </div>

        {/* Mobile Menu */}
        {mobileOpen && (
          <div className="lg:hidden border-t border-emerald-100 bg-white px-4 py-3 space-y-2">
            {NAV_LINKS.map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium ${
                    isActive
                      ? 'bg-emerald-50 text-emerald-700 font-semibold'
                      : 'text-slate-600 hover:bg-slate-50'
                  }`
                }
              >
                <span className="flex items-center gap-2">
                  <Icon className="w-4 h-4" />
                  {label}
                </span>
                {to === '/cart' && cart.item_count > 0 && (
                  <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-emerald-600 text-white text-xs font-bold">
                    {cart.item_count}
                  </span>
                )}
              </NavLink>
            ))}

            <button
              type="button"
              onClick={() => {
                setMobileOpen(false)
                setAuthOpen(true)
              }}
              className="btn-primary w-full text-xs py-2.5 mt-2"
            >
              <LogIn className="w-3.5 h-3.5" />
              {userEmail ? userEmail : 'Login / Sign Up'}
            </button>
          </div>
        )}
      </header>

      {/* Login / Sign Up Modal */}
      {authOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
          onClick={() => setAuthOpen(false)}
        >
          <div
            className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-emerald-100 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-slate-900">
                {authTab === 'login' ? 'Login' : 'Sign Up'}
              </h3>
              <button
                type="button"
                onClick={() => setAuthOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 bg-slate-100 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => setAuthTab('login')}
                className={`py-1.5 text-xs font-bold rounded-lg transition ${
                  authTab === 'login' ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-600'
                }`}
              >
                Login
              </button>
              <button
                type="button"
                onClick={() => setAuthTab('signup')}
                className={`py-1.5 text-xs font-bold rounded-lg transition ${
                  authTab === 'signup' ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-600'
                }`}
              >
                Sign Up
              </button>
            </div>

            <form onSubmit={handleAuthSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Password</label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <button type="submit" className="btn-primary w-full py-2.5 text-sm">
                {authTab === 'login' ? 'Login' : 'Create Account'}
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  )
}
