import { AlertTriangle } from 'lucide-react'
import './Suspended.css'

export default function Suspended() {
  return (
    <div className="suspended-page">
      <div className="suspended-card">
        <div className="suspended-icon">
          <AlertTriangle size={48} strokeWidth={1.5} />
        </div>
        <h1 className="suspended-title">Account Suspended</h1>
        <p className="suspended-message">
          Your business account is currently suspended. Please contact the platform administrator for more information.
        </p>
      </div>
    </div>
  )
}
