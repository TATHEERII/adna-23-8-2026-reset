import { Clock } from 'lucide-react'
import './PendingApproval.css'

export default function PendingApproval() {
  return (
    <div className="pending-approval-page">
      <div className="pending-approval-card">
        <div className="pending-approval-icon">
          <Clock size={48} strokeWidth={1.5} />
        </div>
        <h1 className="pending-approval-title">Pending Approval</h1>
        <p className="pending-approval-message">
          Your business setup has been submitted successfully. Your business is currently waiting for approval. You will be able to access the application once the platform administrator approves your business.
        </p>
      </div>
    </div>
  )
}
