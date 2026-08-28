import { api } from './api.js'

export async function createTenant(name) {
  return api.post('/api/tenants', { name })
}

export async function joinTenant(joinCode) {
  return api.post('/api/tenants/join', { join_code: joinCode })
}

export async function regenerateJoinCode(tenantId) {
  return api.post(`/api/tenants/${tenantId}/regenerate-join-code`)
}

export async function getTenants(filters = {}) {
  const params = new URLSearchParams()
  if (filters.status) params.set('status', filters.status)
  if (filters.search) params.set('search', filters.search)
  const qs = params.toString()
  return api.get(`/api/tenants${qs ? `?${qs}` : ''}`)
}

export async function getTenant(id) {
  return api.get(`/api/tenants/${id}`)
}

export async function approveTenant(id) {
  return api.post(`/api/tenants/${id}/approve`)
}

export async function rejectTenant(id, rejectionReason) {
  return api.post(`/api/tenants/${id}/reject`, { rejection_reason: rejectionReason })
}

export async function suspendTenant(id) {
  return api.post(`/api/tenants/${id}/suspend`)
}

export async function reactivateTenant(id) {
  return api.post(`/api/tenants/${id}/reactivate`)
}
