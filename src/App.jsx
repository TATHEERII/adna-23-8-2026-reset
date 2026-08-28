import { useState, useEffect } from 'react'
import './components/PWAInstallPrompt.css';
import PWAInstallPrompt from './components/PWAInstallPrompt';
import { BrowserRouter, Routes, Route, Navigate, useNavigate, useLocation, Link } from 'react-router-dom'
import Layout from './components/layout/Layout'
import Login from './pages/Login'
import ResetPassword from './pages/ResetPassword'
import Onboarding from './pages/Onboarding'
import CreateBusiness from './pages/CreateBusiness'
import JoinBusiness from './pages/JoinBusiness'
import PendingApproval from './pages/PendingApproval'
import Suspended from './pages/Suspended'
import Rejected from './pages/Rejected'
import SuperAdmin from './pages/SuperAdmin'
import Dashboard from './pages/Dashboard'
import Registers from './pages/Registers'
import Purchase from './pages/Purchase'
import Sales from './pages/Sales'
import Expenses from './pages/Expenses'
import Payments from './pages/Payments'
import AccountLedger from './pages/AccountLedger'
import Approvals from './pages/Approvals'
import Reports from './pages/Reports'
import AuditLog from './pages/AuditLog'
import AdminUsers from './pages/AdminUsers'
import Settings from './pages/Settings'
import { AuthProvider } from './context/AuthContext'
import { SettingsProvider } from './context/SettingsContext'
import { DataProvider } from './context/DataContext'
import { getToken } from './services/api'
import { getCurrentUser, logout as apiLogout } from './services/auth'
import { getTenant } from './services/tenants'

function AppContent({ user, loading, checking, handleLogin, handleLogout, setUser, setChecking }) {
  const navigate = useNavigate()
  const location = useLocation()

  useEffect(() => {
    const checkTenant = async () => {
      if (!user?.id) return
      if (checking) return

      setChecking(true)
      try {
        if (user.role === 'super_admin') {
          if (['/onboarding', '/pending-approval', '/suspended', '/rejected'].includes(location.pathname)) {
            navigate('/dashboard', { replace: true })
          }
          return
        }

        if (!user.tenant_id) {
          if (!['/onboarding', '/onboarding/create-business', '/onboarding/join-business', '/login'].includes(location.pathname)) {
            navigate('/onboarding', { replace: true })
          }
          return
        }

        const tenant = await getTenant(user.tenant_id)
        setUser(prev => {
          if (prev?.id !== user.id) return prev
          return { ...prev, tenantStatus: tenant.status, tenantRejectionReason: tenant.rejection_reason || null }
        })

        switch (tenant.status) {
          case 'pending':
            navigate('/pending-approval', { replace: true })
            break
          case 'suspended':
            navigate('/suspended', { replace: true })
            break
          case 'rejected':
            navigate('/rejected', { replace: true })
            break
          case 'active':
          default:
            if (['/onboarding', '/pending-approval', '/suspended', '/rejected'].includes(location.pathname)) {
              navigate('/dashboard', { replace: true })
            }
            break
        }
      } catch (err) {
        console.error('Failed to check tenant:', err)
      } finally {
        setChecking(false)
      }
    }

    checkTenant()
  }, [user?.id])

  return (
    <Routes>
      <Route path="/login" element={user ? <Navigate to="/dashboard" replace /> : <Login onLogin={handleLogin} />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="/onboarding" element={user?.tenant_id ? <Navigate to="/dashboard" replace /> : <Onboarding />} />
      <Route path="/onboarding/create-business" element={<CreateBusiness />} />
      <Route path="/onboarding/join-business" element={<JoinBusiness />} />
      <Route path="/pending-approval" element={user?.tenantStatus !== 'pending' ? <Navigate to="/dashboard" replace /> : <PendingApproval />} />
      <Route path="/suspended" element={user?.tenantStatus !== 'suspended' ? <Navigate to="/dashboard" replace /> : <Suspended />} />
      <Route path="/rejected" element={user?.tenantStatus !== 'rejected' ? <Navigate to="/dashboard" replace /> : <Rejected rejectionReason={user?.tenantRejectionReason} />} />
      <Route path="/super-admin" element={user?.role !== 'super_admin' ? <Navigate to="/dashboard" replace /> : <SuperAdmin />} />
      <Route path="/" element={
        !user ? <Navigate to="/login" replace /> :
        user.role === 'super_admin' || !['pending', 'suspended', 'rejected'].includes(user.tenantStatus)
          ? <Layout user={user} onLogout={handleLogout} />
          : <Navigate to="/dashboard" replace />
      }>
        <Route path="dashboard" element={<Dashboard />} />
        <Route path="registers" element={<Registers />} />
        <Route path="purchase" element={<Purchase />} />
        <Route path="sales" element={<Sales />} />
        <Route path="expenses" element={<Expenses />} />
        <Route path="payments" element={<Payments />} />
        <Route path="account-ledger" element={<AccountLedger />} />
        <Route path="approvals" element={<Approvals />} />
        <Route path="reports" element={<Reports />} />
        <Route path="audit-log" element={<AuditLog />} />
        <Route path="admin" element={<AdminUsers />} />
        <Route path="settings" element={<Settings />} />
      </Route>
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  )
}

export default function App() {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [checking, setChecking] = useState(false)

  useEffect(() => {
    const initAuth = async () => {
      const token = getToken()
      if (token) {
        try {
          const currentUser = await getCurrentUser()
          setUser(currentUser)
        } catch {
          setUser(null)
        }
      }
      setLoading(false)
    }

    initAuth()
  }, [])

  const handleLogin = (loggedInUser) => setUser(loggedInUser)
  const handleLogout = async () => {
    try {
      await apiLogout()
    } catch {
      // ignore logout errors
    }
    setUser(null)
  }

  if (loading) {
    return (
      <div className="loading-screen">
        <p>Loading...</p>
      </div>
    )
  }

  return (
    <BrowserRouter>
      <PWAInstallPrompt />
      <AuthProvider user={user}>
        <SettingsProvider>
          <DataProvider>
            <AppContent 
              user={user} 
              loading={loading} 
              checking={checking}
              handleLogin={handleLogin} 
              handleLogout={handleLogout}
              setUser={setUser}
              setChecking={setChecking}
            />
          </DataProvider>
        </SettingsProvider>
      </AuthProvider>
    </BrowserRouter>
  )
}
