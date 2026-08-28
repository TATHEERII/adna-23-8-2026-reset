import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { createTenant } from '../services/tenants'
import './CreateBusiness.css'

export default function CreateBusiness() {
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const navigate = useNavigate()

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')

    if (!name.trim()) {
      setError('Please enter a business name.')
      return
    }

    setLoading(true)
    try {
      await createTenant(name.trim())
      navigate('/pending-approval')
    } catch (err) {
      setError(err.message || 'Failed to create business. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="create-business-page">
      <div className="create-business-card">
        <Link to="/onboarding" className="create-business-back">← Back</Link>
        <h1 className="create-business-title">Create a Business</h1>
        <p className="create-business-subtitle">
          Enter your business name to create a new workspace.
        </p>
        <form className="create-business-form" onSubmit={handleSubmit}>
          <div className="create-business-field">
            <label htmlFor="business-name">Business Name</label>
            <input
              id="business-name"
              type="text"
              placeholder="Enter business name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoComplete="organization"
            />
          </div>
          {error && <p className="create-business-error">{error}</p>}
          <button type="submit" className="create-business-btn" disabled={loading}>
            {loading ? 'Creating...' : 'Create Business'}
          </button>
        </form>
      </div>
    </div>
  )
}


