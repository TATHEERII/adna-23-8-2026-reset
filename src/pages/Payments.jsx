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
import './Payments.css'

const paymentTypeOptions = [
  { value: 'Paid', label: 'Paid' },
  { value: 'Received', label: 'Received' },
]

const paymentMethodOptions = [
  { value: 'Cash', label: 'Cash' },
  { value: 'Bank', label: 'Bank' },
]

const statusOptions = [
  { value: '', label: 'All Statuses' },
  { value: 'draft', label: 'Draft' },
  { value: 'pending', label: 'Pending Approval' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
]

const statusVariant = (status) => {
  switch (status) {
    case 'active':
      return 'success'
    case 'pending':
      return 'warning'
    case 'rejected':
      return 'danger'
    case 'draft':
      return 'default'
    default:
      return 'default'
  }
}

const generatePaymentNumber = (payments) => {
  const maxNum = payments.reduce((max, pm) => {
    const num = parseInt(pm.paymentNumber.replace('PAY-', ''), 10)
    return num > max ? num : max
  }, 0)
  return `PAY-${String(maxNum + 1).padStart(5, '0')}`
}

export default function Payments() {
  const { currencySymbol } = useSettings()

  const formatCurrency = (amount) => {
    const num = Number(amount) || 0
    return `${currencySymbol}${num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  }

  const { payments, createPayment, updatePayment, approveItem, rejectItem, registers } = useData()
  const [search, setSearch] = useState('')
  const [dateFilter, setDateFilter] = useState('')
  const [registerFilter, setRegisterFilter] = useState('')
  const [typeFilter, setTypeFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [showViewModal, setShowViewModal] = useState(false)
  const [showRejectModal, setShowRejectModal] = useState(false)
  const [selectedPayment, setSelectedPayment] = useState(null)
  const [rejectionReason, setRejectionReason] = useState('')
  const [amountError, setAmountError] = useState('')

  const [formData, setFormData] = useState({
    date: new Date().toISOString().split('T')[0],
    registerId: '',
    type: 'Paid',
    partyName: '',
    reference: '',
    amount: '',
    paymentMethod: 'Cash',
    description: '',
    notes: '',
  })

  const current = useAuth()

  const activeRegisters = useMemo(() => {
    return registers.filter((r) => r.status === 'active')
  }, [registers])

  const activeRegisterOptions = activeRegisters.map((r) => ({
    value: r.id,
    label: r.name,
  }))

  const filtered = useMemo(() => {
    return payments.filter((pm) => {
      const matchesSearch =
        !search ||
        pm.paymentNumber.toLowerCase().includes(search.toLowerCase()) ||
        pm.partyName.toLowerCase().includes(search.toLowerCase()) ||
        pm.reference.toLowerCase().includes(search.toLowerCase()) ||
        pm.description.toLowerCase().includes(search.toLowerCase()) ||
        pm.register.toLowerCase().includes(search.toLowerCase())
      const matchesDate = !dateFilter || pm.date === dateFilter
      const matchesRegister = !registerFilter || pm.registerId === registerFilter
      const matchesType = !typeFilter || pm.type === typeFilter
      const matchesStatus = !statusFilter || pm.status === statusFilter
      return matchesSearch && matchesDate && matchesRegister && matchesType && matchesStatus
    })
  }, [payments, search, dateFilter, registerFilter, typeFilter, statusFilter])

  const resetForm = () => {
    setFormData({
      date: new Date().toISOString().split('T')[0],
      registerId: '',
      type: 'Paid',
      partyName: '',
      reference: '',
      amount: '',
      paymentMethod: 'Cash',
      description: '',
      notes: '',
    })
  }

  const handleAmountChange = (e) => {
    const value = e.target.value
    const cleaned = value.replace(/[^0-9.]/g, '')
    const parts = cleaned.split('.')
    const final = parts.length > 2 ? parts[0] + '.' + parts.slice(1).join('') : cleaned

    const hasInvalidChars = value !== cleaned || parts.length > 2

    setFormData((prev) => ({ ...prev, amount: final }))
    setAmountError(hasInvalidChars ? 'Please enter a valid number' : '')
  }

  const handleCreate = async (e) => {
    e.preventDefault()
    if (!formData.partyName.trim() || !formData.registerId || !formData.amount || amountError) return

    const newPayment = {
      paymentNumber: generatePaymentNumber(payments),
      date: formData.date,
      registerId: formData.registerId,
      type: formData.type,
      partyName: formData.partyName.trim(),
      reference: formData.reference.trim(),
      amount: Number(formData.amount) || 0,
      paymentMethod: formData.paymentMethod,
      description: formData.description.trim(),
      notes: formData.notes.trim(),
      status: 'draft',
    }

    try {
      await createPayment(newPayment)
      resetForm()
      setAmountError('')
      setShowCreateModal(false)
    } catch (err) {
      alert(err.message || 'Failed to create payment')
    }
  }

  const handleEditDraft = (payment) => {
    setSelectedPayment(payment)
    setFormData({
      date: payment.date,
      registerId: payment.registerId,
      type: payment.type,
      partyName: payment.partyName || '',
      reference: payment.reference || '',
      amount: String(payment.amount || 0),
      paymentMethod: payment.paymentMethod,
      description: payment.description || '',
      notes: payment.notes || '',
    })
    setShowCreateModal(true)
    setAmountError('')
  }

  const handleUpdateDraft = async (e) => {
    e.preventDefault()
    if (!selectedPayment || !formData.partyName.trim() || !formData.registerId || !formData.amount || amountError) return

    try {
      await updatePayment(selectedPayment.id, {
        paymentNumber: selectedPayment.paymentNumber,
        date: formData.date,
        registerId: formData.registerId,
        type: formData.type,
        partyName: formData.partyName.trim(),
        reference: formData.reference.trim(),
        amount: Number(formData.amount) || 0,
        paymentMethod: formData.paymentMethod,
        description: formData.description.trim(),
        notes: formData.notes.trim(),
      })

      if (selectedPayment.status === 'rejected') {
        await updatePayment(selectedPayment.id, { status: 'pending' })
      }

      resetForm()
      setAmountError('')
      setSelectedPayment(null)
      setShowCreateModal(false)
    } catch (err) {
      alert(err.message || 'Failed to update payment')
    }
  }

  const handleSubmit = async (paymentId) => {
    try {
      await updatePayment(paymentId, { status: 'pending' })
    } catch (err) {
      alert(err.message || 'Failed to submit payment')
    }
  }

  const handleApprove = async (paymentId) => {
    try {
      await approveItem('payment', paymentId)
      setShowViewModal(false)
      setSelectedPayment(null)
    } catch (err) {
      alert(err.message || 'Failed to approve payment')
    }
  }

  const handleReject = async (e) => {
    e.preventDefault()
    if (!selectedPayment || !rejectionReason.trim()) return

    try {
      await rejectItem('payment', selectedPayment.id, rejectionReason.trim())
      setRejectionReason('')
      setShowRejectModal(false)
      setShowViewModal(false)
      setSelectedPayment(null)
    } catch (err) {
      alert(err.message || 'Failed to reject payment')
    }
  }

  const openView = (payment) => {
    setSelectedPayment(payment)
    setShowViewModal(true)
  }

  const openReject = (payment) => {
    setSelectedPayment(payment)
    setRejectionReason('')
    setShowRejectModal(true)
  }

  const canApprove = (payment) => {
    if (payment.status !== 'pending') return false
    if (payment.createdById === current.id) return false
    return true
  }

  const canReject = (payment) => {
    if (payment.status !== 'pending') return false
    if (payment.createdById === current.id) return false
    return true
  }

  const isOwner = (payment) => payment.createdById === current.id

  const columns = [
    { key: 'paymentNumber', label: 'Payment No.' },
    { key: 'date', label: 'Date' },
    { key: 'register', label: 'Register' },
    {
      key: 'type',
      label: 'Type',
      render: (val) => <Badge variant={val === 'Received' ? 'success' : 'danger'}>{val}</Badge>,
    },
    { key: 'partyName', label: 'Party Name' },
    { key: 'reference', label: 'Reference' },
    {
      key: 'amount',
      label: 'Amount',
      render: (val) => <span className="table-amount">{formatCurrency(val)}</span>,
    },
    {
      key: 'paymentMethod',
      label: 'Method',
      render: (val) => <Badge variant={val === 'Cash' ? 'default' : 'info'}>{val}</Badge>,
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

        if (row.status === 'approved') {
          actions.push(
            <span key="readonly" className="table-action-readonly">Read Only</span>
          )
        }

        return <div className="table-actions">{actions}</div>
      },
    },
  ]

  return (
    <div className="payments-page">
      <div className="page-header">
        <h1 className="page-title">Payments</h1>
        <p className="page-subtitle">Record payment transactions inside active registers.</p>
      </div>

      <div className="payments-filter-bar">
        <Input
          placeholder="Search payments..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="payments-search"
        />
        <Input
          type="date"
          value={dateFilter}
          onChange={(e) => setDateFilter(e.target.value)}
          className="payments-filter"
        />
        <Select
          options={activeRegisterOptions}
          value={registerFilter}
          onChange={(e) => setRegisterFilter(e.target.value)}
          className="payments-filter"
          placeholder="All Registers"
        />
        <Select
          options={paymentTypeOptions}
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="payments-filter"
          placeholder="All Types"
        />
        <Select
          options={statusOptions}
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="payments-filter"
        />
        <Button onClick={() => { resetForm(); setShowCreateModal(true) }}>+ New Payment</Button>
      </div>

      <div className="payments-content">
        <div className="payments-content-header">
          <h2 className="payments-content-title">Payment History</h2>
          <span className="payments-content-subtitle">All payment records</span>
        </div>
        <Table columns={columns} data={filtered} emptyText="No payments found. Create your first payment record." cardViewOnMobile />
      </div>
      <FAB onClick={() => { resetForm(); setShowCreateModal(true) }} label="+" />

      <Modal open={showCreateModal} onClose={() => { setShowCreateModal(false); resetForm(); setSelectedPayment(null); }} title={selectedPayment ? 'Edit Payment' : 'New Payment'}>
        <form onSubmit={selectedPayment ? handleUpdateDraft : handleCreate}>
          <FormSection title="Payment Information">
            <Input
              label="Date"
              type="date"
              value={formData.date}
              onChange={(e) => setFormData((prev) => ({ ...prev, date: e.target.value }))}
              required
            />
            <Select
              label="Register"
              options={activeRegisterOptions}
              value={formData.registerId}
              onChange={(e) => setFormData((prev) => ({ ...prev, registerId: e.target.value }))}
              placeholder="Select active register"
              required
            />
            <Select
              label="Type"
              options={paymentTypeOptions}
              value={formData.type}
              onChange={(e) => setFormData((prev) => ({ ...prev, type: e.target.value }))}
            />
            <Input
              label="Party Name"
              placeholder="Enter party name"
              value={formData.partyName}
              onChange={(e) => setFormData((prev) => ({ ...prev, partyName: e.target.value }))}
              required
            />
            <Input
              label="Reference"
              placeholder="Reference number"
              value={formData.reference}
              onChange={(e) => setFormData((prev) => ({ ...prev, reference: e.target.value }))}
            />
            <Input
              label="Amount"
              type="number"
              placeholder="0.00"
              value={formData.amount}
              onChange={handleAmountChange}
              error={amountError}
              min="0"
              step="0.01"
              required
            />
            <Select
              label="Payment Method"
              options={paymentMethodOptions}
              value={formData.paymentMethod}
              onChange={(e) => setFormData((prev) => ({ ...prev, paymentMethod: e.target.value }))}
            />
            <Input
              label="Description"
              placeholder="Brief description (optional)"
              value={formData.description}
              onChange={(e) => setFormData((prev) => ({ ...prev, description: e.target.value }))}
            />
            <Input
              label="Notes"
              placeholder="Additional notes (optional)"
              value={formData.notes}
              onChange={(e) => setFormData((prev) => ({ ...prev, notes: e.target.value }))}
            />
          </FormSection>
          <div className="modal-form-actions">
            <Button type="button" variant="secondary" onClick={() => { setShowCreateModal(false); resetForm(); setSelectedPayment(null); }}>Cancel</Button>
            <Button type="submit">{selectedPayment ? 'Update Payment' : 'Save Draft'}</Button>
          </div>
        </form>
      </Modal>

      <Modal open={showViewModal} onClose={() => { setShowViewModal(false); setSelectedPayment(null); }} title="Payment Details">
        {selectedPayment && (
          <div className="view-details">
            <div className="view-row">
              <span className="view-label">Payment Number</span>
              <span className="view-value">{selectedPayment.paymentNumber}</span>
            </div>
            <div className="view-row">
              <span className="view-label">Date</span>
              <span className="view-value">{selectedPayment.date}</span>
            </div>
            <div className="view-row">
              <span className="view-label">Register</span>
              <span className="view-value">{selectedPayment.register}</span>
            </div>
            <div className="view-row">
              <span className="view-label">Type</span>
              <span className="view-value">{selectedPayment.type}</span>
            </div>
            <div className="view-row">
              <span className="view-label">Party Name</span>
              <span className="view-value">{selectedPayment.partyName}</span>
            </div>
            <div className="view-row">
              <span className="view-label">Reference</span>
              <span className="view-value">{selectedPayment.reference || '-'}</span>
            </div>
            <div className="view-row">
              <span className="view-label">Amount</span>
              <span className="view-value">{formatCurrency(selectedPayment.amount)}</span>
            </div>
            <div className="view-row">
              <span className="view-label">Payment Method</span>
              <span className="view-value">{selectedPayment.paymentMethod}</span>
            </div>
            <div className="view-row">
              <span className="view-label">Description</span>
              <span className="view-value">{selectedPayment.description || '-'}</span>
            </div>
            <div className="view-row">
              <span className="view-label">Notes</span>
              <span className="view-value">{selectedPayment.notes || '-'}</span>
            </div>
            <div className="view-row">
              <span className="view-label">Created By</span>
              <span className="view-value">{selectedPayment.createdBy}</span>
            </div>
            <div className="view-row">
              <span className="view-label">Status</span>
              <span className="view-value"><Badge variant={statusVariant(selectedPayment.status)}>{selectedPayment.status}</Badge></span>
            </div>
            {selectedPayment.status === 'rejected' && selectedPayment.rejectionReason && (
              <div className="view-row view-rejection">
                <span className="view-label">Rejection Reason</span>
                <span className="view-value view-rejection-text">{selectedPayment.rejectionReason}</span>
              </div>
            )}
            <div className="modal-form-actions">
              <Button variant="secondary" onClick={() => { setShowViewModal(false); setSelectedPayment(null); }}>Close</Button>
              {canApprove(selectedPayment) && (
                <Button onClick={() => handleApprove(selectedPayment.id)}>Approve</Button>
              )}
              {canReject(selectedPayment) && (
                <Button variant="danger" onClick={() => { setShowViewModal(false); setShowRejectModal(true); }}>Reject</Button>
              )}
            </div>
          </div>
        )}
      </Modal>

      <Modal open={showRejectModal} onClose={() => { setShowRejectModal(false); setRejectionReason(''); }} title="Reject Payment">
        {selectedPayment && (
          <form onSubmit={handleReject}>
            <p className="reject-info">You are rejecting <strong>{selectedPayment.paymentNumber}</strong> created by <strong>{selectedPayment.createdBy}</strong>.</p>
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
    </div>
  )
}
