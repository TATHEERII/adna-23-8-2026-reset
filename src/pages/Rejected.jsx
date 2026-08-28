import { XCircle } from 'lucide-react'
import './Rejected.css'

export default function Rejected({ rejectionReason }) {
  return (
    <div className="rejected-page">
      <div className="rejected-card">
        <div className="rejected-icon">
          <XCircle size={48} strokeWidth={1.5} />
        </div>
        <h1 className="rejected-title">Registration Rejected</h1>
        <p className="rejected-message">
          Your business registration was not approved.
        </p>
        {rejectionReason && (
          <div className="rejected-reason">
            <span className="rejected-reason-label">Reason:</span>
            <p className="rejected-reason-text">{rejectionReason}</p>
          </div>
        )}
      </div>
    </div>
  )
}
