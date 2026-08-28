import { Link } from 'react-router-dom'
import { Building2, Users } from 'lucide-react'
import './Onboarding.css'

export default function Onboarding() {
  return (
    <div className="onboarding-page">
      <div className="onboarding-card">
        <h1 className="onboarding-title">
          Welcome! Get started by creating or joining a business.
        </h1>
        <p className="onboarding-subtitle">
          Start fresh by setting up your own workspace, or join an existing
          business with an invite from your team.
        </p>

        <div className="onboarding-options">
          <Link to="/onboarding/create-business" className="onboarding-option-link">
            <button
              type="button"
              className="onboarding-option"
            >
              <span className="onboarding-option-icon onboarding-option-icon--create">
                <Building2 size={32} strokeWidth={2} />
              </span>
              <span className="onboarding-option-title">Create New Business</span>
              <span className="onboarding-option-desc">
                Set up a new workspace and invite your team to start managing
                finances.
              </span>
            </button>
          </Link>

          <Link to="/onboarding/join-business" className="onboarding-option-link">
            <button
              type="button"
              className="onboarding-option"
            >
              <span className="onboarding-option-icon onboarding-option-icon--join">
                <Users size={32} strokeWidth={2} />
              </span>
              <span className="onboarding-option-title">Join Existing Business</span>
              <span className="onboarding-option-desc">
                Already have a team? Enter your invite code to join an existing
                business.
              </span>
            </button>
          </Link>
        </div>
      </div>
    </div>
  )
}
