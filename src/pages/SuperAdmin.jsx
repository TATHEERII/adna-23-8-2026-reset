import { useState, useEffect, useMemo, useCallback } from 'react'
import { Navigate } from 'react-router-dom'
import { Check, X, AlertTriangle, RefreshCw, Users, Clock, ShieldCheck, ShieldOff } from 'lucide-react'
import Badge from '../components/ui/Badge'
import Button from '../components/ui/Button'
import Table from '../components/ui/Table'
import { useAuth } from '../context/AuthContext'
import { getTenants, approveTenant, rejectTenant, suspendTenant, reactivateTenant } from '../services/tenants'
import './SuperAdmin.css'

const TABS = [
  { key: 'Pending', label: 'Pending', icon: Clock },
  { key: 'Active', label: 'Active', icon: ShieldCheck },
  { key: 'Rejected', label: 'Rejected', icon: X },
  { key: 'Suspended', label: 'Suspended', icon: ShieldOff },
  { key: 'All', label: 'All', icon: Users },
]

const formatDate = (dateStr) => {
  if (!dateStr) return '-'
  return new Date(dateStr).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
}

const statusVariant = (status) => {
  switch (status) {
    case 'active': return 'success'
    case 'pending': return 'warning'
    case 'rejected': return 'danger'
    case 'suspended': return 'danger'
    default: return 'default'
  }
}

export default function SuperAdmin() {
  const user = useAuth()

  const [tenants, setTenants] = useState([])
  const [activeTab, setActiveTab] = useState('Pending')
  const [loading, setLoading] = useState(true)
  const [rejectingId, setRejectingId] = useState(null)
  const [rejectionReason, setRejectionReason] = useState('')
  const [actionLoading, setActionLoading] = useState(null)

  if (user?.role !== 'super_admin') {
    return <Navigate to="/dashboard" replace />
  }

  const fetchTenants = useCallback(async () => {
    setLoading(true)
    try {
      const status = activeTab === 'All' ? undefined : activeTab.toLowerCase()
      const data = await getTenants({ status })
      setTenants(data || [])
    } catch (err) {
      console.error('Failed to fetch tenants', err)
      setTenants([])
    } finally {
      setLoading(false)
    }
  }, [activeTab])

  useEffect(() => {
    fetchTenants()
  }, [fetchTenants])

  const handleApprove = async (id) => {
    setActionLoading(id)
    try {
      await approveTenant(id)
      await fetchTenants()
    } catch (err) {
      console.error('Failed to approve tenant', err)
      alert(err.message || 'Failed to approve tenant')
    } finally {
      setActionLoading(null)
    }
  }

  const handleRejectSubmit = async (id) => {
    setActionLoading(id)
    try {
      await rejectTenant(id, rejectionReason)
      setRejectingId(null)
      setRejectionReason('')
      await fetchTenants()
    } catch (err) {
      console.error('Failed to reject tenant', err)
      alert(err.message || 'Failed to reject tenant')
    } finally {
      setActionLoading(null)
    }
  }

  const handleSuspend = async (id) => {
    setActionLoading(id)
    try {
      await suspendTenant(id)
      await fetchTenants()
    } catch (err) {
      console.error('Failed to suspend tenant', err)
      alert(err.message || 'Failed to suspend tenant')
    } finally {
      setActionLoading(null)
    }
  }

  const handleReactivate = async (id) => {
    setActionLoading(id)
    try {
      await reactivateTenant(id)
      await fetchTenants()
    } catch (err) {
      console.error('Failed to reactivate tenant', err)
      alert(err.message || 'Failed to reactivate tenant')
    } finally {
      setActionLoading(null)
    }
  }

  const openRejectForm = (id) => {
    setRejectingId(id)
    setRejectionReason('')
  }

  const cancelReject = () => {
    setRejectingId(null)
    setRejectionReason('')
  }

  const columns = useMemo(() => [
    {
      key: 'name',
      label: 'Business Name',
      render: (val) => <span className="sa-business-name">{val}</span>,
    },
    {
      key: 'id',
      label: 'ID',
      render: (val) => <span className="sa-tenant-id">{val.slice(0, 8)}</span>,
    },
    {
      key: 'created_by',
      label: 'Creator',
      render: (val) => val || '-',
    },
    {
      key: 'email',
      label: 'Email',
      render: (_, row) => row.creator_email || '-',
    },
    {
      key: 'created_at',
      label: 'Created Date',
      render: (val) => formatDate(val),
    },
    {
      key: 'status',
      label: 'Status',
      render: (val) => <Badge variant={statusVariant(val)}>{val}</Badge>,
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (_, row) => {
        const isActing = actionLoading === row.id
        if (rejectingId === row.id) {
          return (
            <div className="sa-reject-form">
              <input
                type="text"
                placeholder="Rejection reason..."
                value={rejectionReason}
                onChange={(e) => setRejectionReason(e.target.value)}
                className="sa-reject-input"
                autoFocus
              />
              <div className="sa-reject-actions">
                <button
                  className="sa-btn sa-btn-confirm-reject"
                  onClick={() => handleRejectSubmit(row.id)}
                  disabled={isActing}
                >
                  <X size={14} /> Confirm
                </button>
                <button className="sa-btn sa-btn-cancel" onClick={cancelReject} disabled={isActing}>
                  Cancel
                </button>
              </div>
            </div>
          )
        }

        switch (row.status) {
          case 'pending':
            return (
              <div className="sa-actions">
                <button
                  className="sa-btn sa-btn-approve"
                  onClick={() => handleApprove(row.id)}
                  disabled={isActing}
                  title="Approve"
                >
                  <Check size={14} /> Approve
                </button>
                <button
                  className="sa-btn sa-btn-reject"
                  onClick={() => openRejectForm(row.id)}
                  disabled={isActing}
                  title="Reject"
                >
                  <X size={14} /> Reject
                </button>
              </div>
            )
          case 'active':
            return (
              <div className="sa-actions">
                <button
                  className="sa-btn sa-btn-suspend"
                  onClick={() => handleSuspend(row.id)}
                  disabled={isActing}
                  title="Suspend"
                >
                  <AlertTriangle size={14} /> Suspend
                </button>
              </div>
            )
          case 'rejected':
          case 'suspended':
            return (
              <div className="sa-actions">
                <button
                  className="sa-btn sa-btn-reactivate"
                  onClick={() => handleReactivate(row.id)}
                  disabled={isActing}
                  title="Reactivate"
                >
                  <RefreshCw size={14} /> Reactivate
                </button>
              </div>
            )
          default:
            return null
        }
      },
    },
  ], [actionLoading, rejectingId, rejectionReason])

  const counts = useMemo(() => {
    const c = { pending: 0, active: 0, rejected: 0, suspended: 0 }
    tenants.forEach((t) => {
      if (c[t.status] !== undefined) c[t.status]++
    })
    return c
  }, [tenants])

  return (
    <div className="sa-page">
      <div className="sa-header">
        <h1 className="sa-title">Super Admin Dashboard</h1>
        <p className="sa-subtitle">Manage tenant approvals and account status.</p>
      </div>

      <div className="sa-tabs">
        {TABS.map((tab) => {
          const Icon = tab.icon
          const count = tab.key === 'All' ? tenants.length : counts[tab.key.toLowerCase()] ?? 0
          return (
            <button
              key={tab.key}
              className={`sa-tab ${activeTab === tab.key ? 'sa-tab-active' : ''}`}
              onClick={() => setActiveTab(tab.key)}
            >
              <Icon size={16} />
              <span>{tab.label}</span>
              <span className="sa-tab-count">{count}</span>
            </button>
          )
        })}
      </div>

      <div className="sa-content">
        {loading ? (
          <p className="sa-loading">Loading tenants...</p>
        ) : (
          <Table
            columns={columns}
            data={tenants}
            emptyText={`No ${activeTab === 'All' ? '' : activeTab.toLowerCase()} tenants found.`}
            cardViewOnMobile
          />
        )}
      </div>
    </div>
  )
}