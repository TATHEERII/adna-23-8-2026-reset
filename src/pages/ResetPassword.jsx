import { useState, useEffect } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { resetPassword } from '../services/auth.js'
import './ResetPassword.css'

export default function ResetPassword() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const token = searchParams.get('token')

  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)

  useEffect(() => {
    if (!token) {
      setError('Invalid or missing reset token.')
    }
  }, [token])

  const validate = () => {
    if (!password.trim() || !confirmPassword.trim()) {
      setError('Please enter both password fields.')
      return false
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.')
      return false
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.')
      return false
    }
    return true
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')

    if (!validate()) return
    if (!token) {
      setError('Invalid or missing reset token.')
      return
    }

    setLoading(true)

    try {
      await resetPassword(token, password.trim())
      setSuccess(true)
      setTimeout(() => navigate('/login'), 3000)
    } catch (err) {
      setError(err.message || 'Something went wrong. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  if (!token && !error) {
    return (
      <div className="reset-page">
        <div className="reset-card">
          <div className="reset-header">
            <div className="reset-logo">📦</div>
            <h1>ImportBiz Accounting</h1>
            <p>Loading...</p>
          </div>
        </div>
      </div>
    )
  }

  if (success) {
    return (
      <div className="reset-page">
        <div className="reset-card">
          <div className="reset-header">
            <div className="reset-logo">📦</div>
            <h1>ImportBiz Accounting</h1>
            <p>Password reset successful!</p>
          </div>
          <p className="reset-success-msg">Your password has been reset. Redirecting to login...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="reset-page">
      <div className="reset-card">
        <div className="reset-header">
          <div className="reset-logo">📦</div>
          <h1>ImportBiz Accounting</h1>
          <p>Set a new password</p>
        </div>
        <form className="reset-form" onSubmit={handleSubmit}>
          <div className="reset-field">
            <label htmlFor="reset-password">New Password</label>
            <div className="reset-password-wrap">
              <input
                id="reset-password"
                type={showPassword ? 'text' : 'password'}
                placeholder="Enter new password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
              />
              <button
                type="button"
                className="reset-password-toggle"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? '🙈' : '👁️'}
              </button>
            </div>
          </div>
          <div className="reset-field">
            <label htmlFor="reset-confirm">Confirm Password</label>
            <div className="reset-password-wrap">
              <input
                id="reset-confirm"
                type={showPassword ? 'text' : 'password'}
                placeholder="Confirm new password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                autoComplete="new-password"
              />
            </div>
          </div>
          {error && <p className="reset-error">{error}</p>}
          <button type="submit" className="reset-btn" disabled={loading || !token}>
            {loading && <span className="reset-spinner" />}
            {loading ? 'Resetting...' : 'Reset Password'}
          </button>
        </form>
      </div>
    </div>
  )
}
