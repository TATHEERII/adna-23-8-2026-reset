import { useState, useEffect } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { LogOut } from 'lucide-react'
import './Sidebar.css'

const allNavItems = [
  { path: '/dashboard', label: 'Dashboard', icon: '📊', roles: ['owner', 'admin', 'member'] },
  { path: '/registers', label: 'Registers', icon: '📒', roles: ['owner', 'admin', 'member'] },
  { path: '/purchase', label: 'Purchase', icon: '🛒', roles: ['owner', 'admin', 'member'] },
  { path: '/sales', label: 'Sales', icon: '💰', roles: ['owner', 'admin', 'member'] },
  { path: '/expenses', label: 'Expenses', icon: '🧾', roles: ['owner', 'admin', 'member'] },
  { path: '/payments', label: 'Payments', icon: '💳', roles: ['owner', 'admin', 'member'] },
  { path: '/account-ledger', label: 'Account Ledger', icon: '📋', roles: ['owner', 'admin', 'member'] },
  { path: '/approvals', label: 'Approvals', icon: '✅', roles: ['owner', 'admin', 'member'] },
  { path: '/reports', label: 'Reports', icon: '📈', roles: ['owner', 'admin', 'member'] },
  { path: '/audit-log', label: 'Audit Log', icon: '🕒', roles: ['owner', 'admin', 'member'] },
  { path: '/super-admin', label: 'Super Admin', icon: '👥', roles: ['super_admin'] },
  { path: '/settings', label: 'Settings', icon: '⚙️', roles: ['owner', 'admin', 'member', 'super_admin'] },
]

export default function Sidebar({ user, onClose, sidebarOpen, collapsed, onLogout }) {
  const location = useLocation()
  const navItems = allNavItems.filter((item) => item.roles.includes(user?.role || 'user'))

  useEffect(() => {
    onClose?.()
  }, [location.pathname])

  const handleLogout = () => {
    onLogout?.()
  }

  return (
    <aside className={`sidebar ${sidebarOpen ? 'sidebar-open' : ''} ${collapsed ? 'sidebar-collapsed' : ''}`}>
      <div className="sidebar-brand">
        <div className="sidebar-logo">📦</div>
        <div className="sidebar-title">
          <span className="sidebar-title-main">ImportBiz</span>
          <span className="sidebar-title-sub">Accounting</span>
        </div>
      </div>
      <nav className="sidebar-nav">
        {navItems.map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            className={({ isActive }) => `sidebar-link ${isActive ? 'sidebar-link-active' : ''}`}
          >
            <span className="sidebar-link-icon">{item.icon}</span>
            <span className="sidebar-link-label">{item.label}</span>
          </NavLink>
        ))}
      </nav>
      <div className="sidebar-footer">
        <button type="button" className="sidebar-logout" onClick={handleLogout}>
          <span className="sidebar-logout-icon"><LogOut size={18} strokeWidth={2} /></span>
          <span className="sidebar-logout-label">Logout</span>
        </button>
        <p className="sidebar-copyright">© 2026 ImportBiz</p>
      </div>
    </aside>
  )
}
