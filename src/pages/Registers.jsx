import { useState, useMemo } from 'react'
import { useSettings } from '../context/SettingsContext'
import Badge from '../components/ui/Badge'
import Button from '../components/ui/Button'
import Input from '../components/ui/Input'
import Select from '../components/ui/Select'
import Modal from '../components/ui/Modal'
import FormLayout, { FormSection } from '../components/ui/FormLayout'
import Table from '../components/ui/Table'
import FAB from '../components/ui/FAB'
import { useAuth } from '../context/AuthContext'
import { useData } from '../context/DataContext'
import './Registers.css'

const registerTypes = [
  { value: 'Import', label: 'Import' },
  { value: 'Sales', label: 'Sales' },
  { value: 'Purchase', label: 'Purchase' },
  { value: 'Expense', label: 'Expense' },
  { value: 'General', label: 'General' },
]

const statusOptions = [
  { value: '', label: 'All Statuses' },
  { value: 'draft', label: 'Draft' },
  { value: 'pending', label: 'Pending Approval' },
  { value: 'active', label: 'Active' },
  { value: 'pending_closure', label: 'Pending Closure' },
  { value: 'pending_reopen', label: 'Pending Reopen' },
  { value: 'closed', label: 'Closed' },
  { value: 'rejected', label: 'Rejected' },
]

const statusVariant = (status) => {
  switch (status) {
    case 'active':
      return 'success'
    case 'pending':
      return 'warning'
    case 'pending_closure':
      return 'warning'
    case 'pending_reopen':
      return 'warning'
    case 'closed':
      return 'default'
    case 'rejected':
      return 'danger'
    case 'draft':
      return 'default'
    default:
      return 'default'
  }
}

export default function Registers() {
  const { currencySymbol } = useSettings()

  const formatCurrency = (amount) => {
    const num = Number(amount) || 0
    return `${currencySymbol}${num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  }

  const { registers, createRegister, updateRegister, approveItem, rejectItem, requestClosure, approveClosure, rejectClosure, requestReopen, approveReopen, rejectReopen } = useData()
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [showViewModal, setShowViewModal] = useState(false)
  const [showRejectModal, setShowRejectModal] = useState(false)
  const [showClosureModal, setShowClosureModal] = useState(false)
  const [showReopenModal, setShowReopenModal] = useState(false)
  const [selectedRegister, setSelectedRegister] = useState(null)
  const [rejectionReason, setRejectionReason] = useState('')
  const [openingBalanceError, setOpeningBalanceError] = useState('')
  const [closureReason, setClosureReason] = useState('')
  const [reopenReason, setReopenReason] = useState('')

  const [formData, setFormData] = useState({
    name: '',
    type: 'Import',
    openingBalance: '',
    description: '',
  })

  const current = useAuth()

  const filtered = useMemo(() => {
    return registers.filter((r) => {
      const matchesSearch =
        !search ||
        r.name.toLowerCase().includes(search.toLowerCase()) ||
        r.owner.toLowerCase().includes(search.toLowerCase()) ||
        r.type.toLowerCase().includes(search.toLowerCase())
      const matchesStatus = !statusFilter || r.status === statusFilter
      return matchesSearch && matchesStatus
    })
  }, [registers, search, statusFilter])

  const resetForm = () => {
    setFormData({ name: '', type: 'Import', openingBalance: '', description: '' })
  }

  const handleOpeningBalanceChange = (e) => {
    const value = e.target.value
    const cleaned = value.replace(/[^0-9.]/g, '')
    const parts = cleaned.split('.')
    const final = parts.length > 2 ? parts[0] + '.' + parts.slice(1).join('') : cleaned

    const hasInvalidChars = value !== cleaned || parts.length > 2

    setFormData((prev) => ({ ...prev, openingBalance: final }))
    setOpeningBalanceError(hasInvalidChars ? 'Please enter a valid number' : '')
  }

  const handleCreate = async (e) => {
    e.preventDefault()
    if (!formData.name.trim() || openingBalanceError) return

    const newRegister = {
      name: formData.name.trim(),
      type: formData.type,
      openingBalance: Number(formData.openingBalance) || 0,
      description: formData.description.trim(),
      status: 'draft',
    }

    try {
      await createRegister(newRegister)
      resetForm()
      setOpeningBalanceError('')
      setShowCreateModal(false)
    } catch (err) {
      alert(err.message || 'Failed to create register')
    }
  }

  const handleEditDraft = (register) => {
    setSelectedRegister(register)
    setFormData({
      name: register.name,
      type: register.type,
      openingBalance: String(register.openingBalance || 0),
      description: register.description || '',
    })
    setShowCreateModal(true)
    setOpeningBalanceError('')
  }

  const handleUpdateDraft = async (e) => {
    e.preventDefault()
    if (!selectedRegister || !formData.name.trim() || openingBalanceError) return

    try {
      await updateRegister(selectedRegister.id, {
        name: formData.name.trim(),
        type: formData.type,
        openingBalance: Number(formData.openingBalance) || 0,
        description: formData.description.trim(),
      })

      if (selectedRegister.status === 'rejected') {
        await updateRegister(selectedRegister.id, { status: 'pending' })
      }

      resetForm()
      setOpeningBalanceError('')
      setSelectedRegister(null)
      setShowCreateModal(false)
    } catch (err) {
      alert(err.message || 'Failed to update register')
    }
  }

  const handleSubmit = async (registerId) => {
    try {
      await updateRegister(registerId, { status: 'pending' })
    } catch (err) {
      alert(err.message || 'Failed to submit register')
    }
  }

  const handleApprove = async (registerId) => {
    try {
      await approveItem('register', registerId)
      setShowViewModal(false)
      setSelectedRegister(null)
    } catch (err) {
      alert(err.message || 'Failed to approve register')
    }
  }

  const handleReject = async (e) => {
    e.preventDefault()
    if (!selectedRegister || !rejectionReason.trim()) return

    try {
      await rejectItem('register', selectedRegister.id, rejectionReason.trim())
      setRejectionReason('')
      setShowRejectModal(false)
      setShowViewModal(false)
      setSelectedRegister(null)
    } catch (err) {
      alert(err.message || 'Failed to reject register')
    }
  }

  const handleRequestClosure = async (e) => {
    e.preventDefault()
    if (!selectedRegister || !closureReason.trim()) return

    try {
      await requestClosure(selectedRegister.id, closureReason.trim())
      setClosureReason('')
      setShowClosureModal(false)
      setShowViewModal(false)
      setSelectedRegister(null)
    } catch (err) {
      alert(err.message || 'Failed to request closure')
    }
  }

  const handleApproveClosure = async (registerId) => {
    try {
      await approveClosure(registerId)
      setShowViewModal(false)
      setSelectedRegister(null)
    } catch (err) {
      alert(err.message || 'Failed to approve closure')
    }
  }

  const handleRejectClosure = async (e) => {
    e.preventDefault()
    if (!selectedRegister || !rejectionReason.trim()) return

    try {
      await rejectClosure(selectedRegister.id, rejectionReason.trim())
      setRejectionReason('')
      setShowClosureModal(false)
      setShowViewModal(false)
      setSelectedRegister(null)
    } catch (err) {
      alert(err.message || 'Failed to reject closure')
    }
  }

  const handleRequestReopen = async (e) => {
    e.preventDefault()
    if (!selectedRegister || !reopenReason.trim()) return

    try {
      await requestReopen(selectedRegister.id, reopenReason.trim())
      setReopenReason('')
      setShowReopenModal(false)
      setShowViewModal(false)
      setSelectedRegister(null)
    } catch (err) {
      alert(err.message || 'Failed to request reopen')
    }
  }

  const handleApproveReopen = async (registerId) => {
    try {
      await approveReopen(registerId)
      setShowViewModal(false)
      setSelectedRegister(null)
    } catch (err) {
      alert(err.message || 'Failed to approve reopen')
    }
  }

  const handleRejectReopen = async (e) => {
    e.preventDefault()
    if (!selectedRegister || !rejectionReason.trim()) return

    try {
      await rejectReopen(selectedRegister.id, rejectionReason.trim())
      setRejectionReason('')
      setShowReopenModal(false)
      setShowViewModal(false)
      setSelectedRegister(null)
    } catch (err) {
      alert(err.message || 'Failed to reject reopen')
    }
  }

  const openClosureRequest = (register) => {
    setSelectedRegister(register)
    setClosureReason('')
    setShowClosureModal(true)
  }

  const openReopenRequest = (register) => {
    setSelectedRegister(register)
    setReopenReason('')
    setShowReopenModal(true)
  }

  const openView = (register) => {
    setSelectedRegister(register)
    setShowViewModal(true)
  }

  const openReject = (register) => {
    setSelectedRegister(register)
    setRejectionReason('')
    setShowRejectModal(true)
  }

  const canApprove = (register) => {
    if (register.status !== 'pending') return false
    if (register.ownerId === current.id) return false
    return true
  }

  const canReject = (register) => {
    if (register.status !== 'pending') return false
    if (register.ownerId === current.id) return false
    return true
  }

  const canApproveClosure = (register) => {
    if (register.status !== 'pending_closure') return false
    if (register.requestedById && register.requestedById === current.id) return false
    return true
  }

  const canRejectClosure = (register) => {
    if (register.status !== 'pending_closure') return false
    if (register.requestedById && register.requestedById === current.id) return false
    return true
  }

  const canApproveReopen = (register) => {
    if (register.status !== 'pending_reopen') return false
    if (register.requestedById && register.requestedById === current.id) return false
    return true
  }

  const canRejectReopen = (register) => {
    if (register.status !== 'pending_reopen') return false
    if (register.requestedById && register.requestedById === current.id) return false
    return true
  }

  const isOwner = (register) => register.ownerId === current.id

  const columns = [
    { key: 'name', label: 'Register Name' },
    { key: 'owner', label: 'Owner' },
    { key: 'type', label: 'Type', render: (val) => <Badge variant="info">{val}</Badge> },
    { key: 'openingBalance', label: 'Opening Balance', render: (val) => <span className="table-amount">{formatCurrency(val)}</span> },
    { key: 'createdDate', label: 'Created Date' },
    {
      key: 'status',
      label: 'Status',
      render: (val) => <Badge variant={statusVariant(val)}>{val}</Badge>,
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (_, row) => {
        const actions = []
        actions.push(
          <button key="view" className="table-action-btn" onClick={() => openView(row)} title="View">
            View
          </button>
        )

        if (row.status === 'draft' && isOwner(row)) {
          actions.push(
            <button key="edit" className="table-action-btn" onClick={() => handleEditDraft(row)} title="Edit Draft">
              Edit
            </button>
          )
          actions.push(
            <button key="submit" className="table-action-btn table-action-btn-primary" onClick={() => handleSubmit(row.id)} title="Submit for Approval">
              Submit
            </button>
          )
        }

        if (row.status === 'rejected' && isOwner(row)) {
          actions.push(
            <button key="resubmit" className="table-action-btn table-action-btn-primary" onClick={() => handleEditDraft(row)} title="Edit and Resubmit">
              Edit & Resubmit
            </button>
          )
        }

        if (canApprove(row)) {
          actions.push(
            <button key="approve" className="table-action-btn table-action-btn-success" onClick={() => handleApprove(row.id)} title="Approve">
              Approve
            </button>
          )
        }

        if (canReject(row)) {
          actions.push(
            <button key="reject" className="table-action-btn table-action-btn-danger" onClick={() => openReject(row)} title="Reject">
              Reject
            </button>
          )
        }

        if (row.status === 'active') {
          actions.push(
            <button key="close" className="table-action-btn table-action-btn-danger" onClick={() => openClosureRequest(row)} title="Request Closure">
              Request Closure
            </button>
          )
        }

        if (row.status === 'closed') {
          actions.push(
            <button key="reopen" className="table-action-btn table-action-btn-primary" onClick={() => openReopenRequest(row)} title="Request Reopen">
              Request Reopen
            </button>
          )
        }

        if (row.status === 'active') {
          actions.push(
            <span key="readonly" className="table-action-readonly">Read Only</span>
          )
        }

        if (row.status === 'pending_closure') {
          actions.push(
            <span key="closure-pending" className="table-action-readonly">Closure Pending</span>
          )
        }

        if (row.status === 'pending_reopen') {
          actions.push(
            <span key="reopen-pending" className="table-action-readonly">Reopen Pending</span>
          )
        }

        if (row.status === 'closed') {
          actions.push(
            <span key="closed" className="table-action-readonly">Closed</span>
          )
        }

        return <div className="table-actions">{actions}</div>
      },
    },
  ]

  return (
    <div className="registers-page">
      <div className="page-header">
        <h1 className="page-title">Registers / Ledgers</h1>
        <p className="page-subtitle">Create and manage business registers.</p>
      </div>

      <div className="registers-filter-bar">
        <Input
          placeholder="Search registers..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="registers-search"
        />
        <Select
          options={statusOptions}
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="registers-filter"
        />
        <Button onClick={() => { resetForm(); setShowCreateModal(true) }}>+ New Register</Button>
      </div>

      <div className="registers-content">
        <div className="registers-content-header">
          <h2 className="registers-content-title">Registers</h2>
          <span className="registers-content-subtitle">Manage your business registers</span>
        </div>
        <Table columns={columns} data={filtered} emptyText="No registers found. Create your first register to get started." cardViewOnMobile />
      </div>
      <FAB onClick={() => { resetForm(); setShowCreateModal(true) }} label="+" />

      <Modal open={showCreateModal} onClose={() => { setShowCreateModal(false); resetForm(); setSelectedRegister(null); }} title={selectedRegister ? 'Edit Register' : 'Create New Register'}>
        <form onSubmit={selectedRegister ? handleUpdateDraft : handleCreate}>
          <FormSection title="Register Information">
            <Input
              label="Register Name"
              placeholder="Enter register name"
              value={formData.name}
              onChange={(e) => setFormData((prev) => ({ ...prev, name: e.target.value }))}
              required
            />
            <Select
              label="Register Type"
              options={registerTypes}
              value={formData.type}
              onChange={(e) => setFormData((prev) => ({ ...prev, type: e.target.value }))}
            />
            <Input
              label="Opening Balance"
              type="number"
              placeholder="0.00"
              value={formData.openingBalance}
              onChange={handleOpeningBalanceChange}
              error={openingBalanceError}
              min="0"
              step="0.01"
            />
            <Input
              label="Description"
              placeholder="Brief description (optional)"
              value={formData.description}
              onChange={(e) => setFormData((prev) => ({ ...prev, description: e.target.value }))}
            />
          </FormSection>
          <div className="modal-form-actions">
            <Button type="button" variant="secondary" onClick={() => { setShowCreateModal(false); resetForm(); setSelectedRegister(null); }}>Cancel</Button>
            <Button type="submit">{selectedRegister ? 'Update Register' : 'Create Register'}</Button>
          </div>
        </form>
      </Modal>

      <Modal open={showViewModal} onClose={() => { setShowViewModal(false); setSelectedRegister(null); }} title="Register Details">
        {selectedRegister && (
          <div className="view-details">
            <div className="view-row">
              <span className="view-label">Register Name</span>
              <span className="view-value">{selectedRegister.name}</span>
            </div>
            <div className="view-row">
              <span className="view-label">Owner</span>
              <span className="view-value">{selectedRegister.owner}</span>
            </div>
            <div className="view-row">
              <span className="view-label">Type</span>
              <span className="view-value">{selectedRegister.type}</span>
            </div>
            <div className="view-row">
              <span className="view-label">Opening Balance</span>
              <span className="view-value">{formatCurrency(selectedRegister.openingBalance)}</span>
            </div>
            <div className="view-row">
              <span className="view-label">Created Date</span>
              <span className="view-value">{selectedRegister.createdDate}</span>
            </div>
            <div className="view-row">
              <span className="view-label">Status</span>
              <span className="view-value"><Badge variant={statusVariant(selectedRegister.status)}>{selectedRegister.status}</Badge></span>
            </div>
            {(selectedRegister.status === 'pending_closure' || selectedRegister.status === 'pending_reopen') && selectedRegister.requestedBy && (
              <div className="view-row">
                <span className="view-label">Requested By</span>
                <span className="view-value">{selectedRegister.requestedBy}</span>
              </div>
            )}
            {selectedRegister.status === 'closed' && selectedRegister.closedAt && (
              <div className="view-row">
                <span className="view-label">Closed Date</span>
                <span className="view-value">{new Date(selectedRegister.closedAt).toLocaleString()}</span>
              </div>
            )}
            <div className="view-row">
              <span className="view-label">Description</span>
              <span className="view-value">{selectedRegister.description || '-'}</span>
            </div>
            {selectedRegister.status === 'rejected' && selectedRegister.rejectionReason && (
              <div className="view-row view-rejection">
                <span className="view-label">Rejection Reason</span>
                <span className="view-value view-rejection-text">{selectedRegister.rejectionReason}</span>
              </div>
            )}
            <div className="modal-form-actions">
              <Button variant="secondary" onClick={() => { setShowViewModal(false); setSelectedRegister(null); }}>Close</Button>
              {canApprove(selectedRegister) && (
                <Button onClick={() => handleApprove(selectedRegister.id)}>Approve</Button>
              )}
              {canReject(selectedRegister) && (
                <Button variant="danger" onClick={() => { setShowViewModal(false); setShowRejectModal(true); }}>Reject</Button>
              )}
              {canApproveClosure(selectedRegister) && (
                <Button onClick={() => handleApproveClosure(selectedRegister.id)}>Approve Closure</Button>
              )}
              {canRejectClosure(selectedRegister) && (
                <Button variant="danger" onClick={() => { setShowViewModal(false); setShowRejectModal(true); }}>Reject Closure</Button>
              )}
              {canApproveReopen(selectedRegister) && (
                <Button onClick={() => handleApproveReopen(selectedRegister.id)}>Approve Reopen</Button>
              )}
              {canRejectReopen(selectedRegister) && (
                <Button variant="danger" onClick={() => { setShowViewModal(false); setShowRejectModal(true); }}>Reject Reopen</Button>
              )}
            </div>
          </div>
        )}
      </Modal>

      <Modal open={showRejectModal} onClose={() => { setShowRejectModal(false); setRejectionReason(''); }} title="Reject Register">
        {selectedRegister && (
          <form onSubmit={handleReject}>
            <p className="reject-info">You are rejecting <strong>{selectedRegister.name}</strong> created by <strong>{selectedRegister.owner}</strong>.</p>
            <Input
              label="Rejection Reason"
              placeholder="Enter reason for rejection"
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
              required
            />
            <div className="modal-form-actions">
              <Button type="button" variant="secondary" onClick={() => { setShowRejectModal(false); setRejectionReason(''); }}>Cancel</Button>
              <Button type="submit" variant="danger">Reject</Button>
            </div>
          </form>
        )}
      </Modal>

      <Modal open={showClosureModal} onClose={() => { setShowClosureModal(false); setClosureReason(''); setSelectedRegister(null); }} title="Request Register Closure">
        {selectedRegister && (
          <form onSubmit={handleRequestClosure}>
            <div className="closure-warning">
              <p><strong>Warning:</strong> Closing this register will lock it for all new transactions (Purchase, Sale, Payment, Expense). Only view access will remain.</p>
              <p>Register: <strong>{selectedRegister.name}</strong></p>
            </div>
            <Input
              label="Reason for Closure"
              placeholder="Enter reason for closure (optional)"
              value={closureReason}
              onChange={(e) => setClosureReason(e.target.value)}
            />
            <div className="modal-form-actions">
              <Button type="button" variant="secondary" onClick={() => { setShowClosureModal(false); setClosureReason(''); setSelectedRegister(null); }}>Cancel</Button>
              <Button type="submit" variant="danger">Request Closure</Button>
            </div>
          </form>
        )}
      </Modal>

      <Modal open={showReopenModal} onClose={() => { setShowReopenModal(false); setReopenReason(''); setSelectedRegister(null); }} title="Request Register Reopen">
        {selectedRegister && (
          <form onSubmit={handleRequestReopen}>
            <div className="closure-warning">
              <p><strong>Note:</strong> Reopening this register will restore it to active status, allowing new transactions (Purchase, Sale, Payment, Expense) again.</p>
              <p>Register: <strong>{selectedRegister.name}</strong></p>
            </div>
            <Input
              label="Reason for Reopen"
              placeholder="Enter reason for reopen (optional)"
              value={reopenReason}
              onChange={(e) => setReopenReason(e.target.value)}
            />
            <div className="modal-form-actions">
              <Button type="button" variant="secondary" onClick={() => { setShowReopenModal(false); setReopenReason(''); setSelectedRegister(null); }}>Cancel</Button>
              <Button type="submit" variant="primary">Request Reopen</Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  )
}
