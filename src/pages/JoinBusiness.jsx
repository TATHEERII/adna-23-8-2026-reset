import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { joinTenant } from '../services/tenants'
import './JoinBusiness.css'

export default function JoinBusiness() {
  const [joinCode, setJoinCode] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const navigate = useNavigate()

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')

    if (!joinCode.trim()) {
      setError('Please enter a join code.')
      return
    }

    setLoading(true)
    try {
      const result = await joinTenant(joinCode.trim())
      if (result && result.status && result.status !== 'active') {
        setError(result.message || 'Your business is not active yet. Please wait for approval.')
        return
      }
      navigate('/dashboard')
    } catch (err) {
      setError(err.message || 'Failed to join business. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="join-business-page">
      <div className="join-business-card">
        <Link to="/onboarding" className="join-business-back">← Back</Link>
        <h1 className="join-business-title">Join a Business</h1>
        <p className="join-business-subtitle">
          Enter the join code shared with you to join an existing business.
        </p>
        <form className="join-business-form" onSubmit={handleSubmit}>
          <div className="join-business-field">
            <label htmlFor="join-code">Join Code</label>
            <input
              id="join-code"
              type="text"
              placeholder="Enter join code"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value)}
              autoComplete="off"
            />
          </div>
          {error && <p className="join-business-error">{error}</p>}
          <button type="submit" className="join-business-btn" disabled={loading}>
            {loading ? 'Joining...' : 'Join Business'}
          </button>
        </form>
      </div>
    </div>
  )
}


