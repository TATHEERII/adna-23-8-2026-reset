import { useState, useEffect, useRef } from 'react'
import { login, forgotPassword } from '../services/auth.js'
import { setToken } from '../services/api.js'
import { useNavigate } from 'react-router-dom'
import './Login.css'

const GOOGLE_CLIENT_ID = '797156899378-c2ngr8skgsrkcct5blfh3hli914asj1m.apps.googleusercontent.com'

export default function Login({ onLogin }) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [view, setView] = useState('login')
  const [success, setSuccess] = useState('')
  const [googleReady, setGoogleReady] = useState(false)
  const googleInitialized = useRef(false)
  const navigate = useNavigate()

  useEffect(() => {
    let interval
    let timeout

    const initGoogle = () => {
      if (!window.google?.accounts?.id) return
      if (googleInitialized.current) return

      clearInterval(interval)
      googleInitialized.current = true

      try {
        google.accounts.id.initialize({
          client_id: GOOGLE_CLIENT_ID,
          callback: handleGoogleCallback,
        })
        setGoogleReady(true)
      } catch (err) {
        setError(err.message)
      }
    }

    interval = setInterval(initGoogle, 100)
    timeout = setTimeout(() => clearInterval(interval), 5000)

    return () => {
      clearInterval(interval)
      clearTimeout(timeout)
    }
  }, [])

  const validate = () => {
    if (!username.trim() || !password.trim()) {
      setError('Please enter both username and password.')
      return false
    }
    return true
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')

    if (!validate()) return

    setLoading(true)

    try {
      const user = await login(username.trim(), password.trim())
      onLogin?.(user)
    } catch (err) {
      setError(err.message || 'Invalid credentials. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  const handleForgotPassword = async (e) => {
    e.preventDefault()
    setError('')
    setSuccess('')
    setLoading(true)
    try {
      await forgotPassword(username.trim())
      setSuccess('If an account with that email/username exists, you will receive a password reset link shortly.')
      setUsername('')
    } catch (err) {
      setError(err.message || 'Something went wrong. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  const handleGoogleSignIn = async () => {
    if (!googleReady) {
      alert('Google Sign-In is not ready yet. Please try again.')
      return
    }

    google.accounts.id.prompt()
  }

  const handleGoogleCallback = async (response) => {
    try {
      console.log('Google callback received, credential length:', response.credential?.length)
      const res = await fetch('/api/auth/google', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id_token: response.credential }),
      })
      const text = await res.text()
      console.log('Google auth response status:', res.status, 'body:', text)
      const data = JSON.parse(text)
      if (!res.ok) throw new Error(data.error || 'Google sign-in failed')
      console.log('Google sign-in success, user:', data.user)
      setToken(data.token)
      onLogin?.(data.user)
      if (!data.user?.tenant_id) {
        navigate('/onboarding')
      }
    } catch (err) {
      console.error('Google sign-in error:', err)
      setError(err.message)
    }
  }

  return (
    <div className="login-page">
      <div className="login-card">
        <div className="login-header">
          <div className="login-logo">??</div>
          <h1>ImportBiz Accounting</h1>
          <p>Sign in to your account</p>
        </div>
        {view === 'login' && (
          <form className="login-form" onSubmit={handleSubmit}>
            <div className="login-field">
              <label htmlFor="login-username">Email / Username</label>
              <input
                id="login-username"
                type="text"
                placeholder="Enter email or username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoComplete="username"
              />
            </div>
            <div className="login-field">
              <label htmlFor="login-password">Password</label>
              <div className="login-password-wrap">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Enter password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  className="login-password-toggle"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? '??' : '???'}
                </button>
              </div>
            </div>
            {error && <p className="login-error">{error}</p>}
            <button type="submit" className="login-btn" disabled={loading}>
              {loading && <span className="login-spinner" />}
              {loading ? 'Signing in...' : 'Sign In'}
            </button>
            <button type="button" className="login-google-btn" onClick={handleGoogleSignIn}>
              <svg className="login-google-icon" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4"/>
                <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
                <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
              </svg>
              Continue with Google
            </button>
            <button type="button" className="login-forgot-link" onClick={() => { setView('forgot'); setError(''); setSuccess('') }}>Forgot Password?</button>
          </form>
        )}
        {view === 'forgot' && (
          <form className="login-form" onSubmit={handleForgotPassword}>
            <div className="login-field">
              <label htmlFor="forgot-username">Enter your email or username</label>
              <input
                id="forgot-username"
                type="text"
                placeholder="Enter email or username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoComplete="username"
              />
            </div>
            {error && <p className="login-error">{error}</p>}
            {success && <p className="login-success">{success}</p>}
            <button type="submit" className="login-btn" disabled={loading}>
              {loading && <span className="login-spinner" />}
              {loading ? 'Sending...' : 'Send Reset Link'}
            </button>
            <button type="button" className="login-forgot-link" onClick={() => { setView('login'); setError(''); setSuccess('') }}>? Back to Sign In</button>
          </form>
        )}
      </div>
    </div>
  )
}

