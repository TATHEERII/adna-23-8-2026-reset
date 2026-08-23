import { api } from './api.js'

export async function getRegisters(filters = {}) {
  const params = new URLSearchParams()
  if (filters.status) params.set('status', filters.status)
  if (filters.owner_id) params.set('owner_id', filters.owner_id)
  const qs = params.toString()
  return api.get(`/api/registers${qs ? `?${qs}` : ''}`)
}

export async function getRegister(id) {
  return api.get(`/api/registers/${id}`)
}

export async function createRegister(data) {
  return api.post('/api/registers', data)
}

export async function updateRegister(id, data) {
  return api.put(`/api/registers/${id}`, data)
}

export async function requestRegisterClosure(id, reason = '') {
  return api.post(`/api/registers/${id}/request-closure`, { reason })
}

export async function requestRegisterReopen(id, reason = '') {
  return api.post(`/api/registers/${id}/request-reopen`, { reason })
}

export async function approveRegisterReopen(id) {
  return api.post(`/api/registers/${id}/approve-reopen`)
}

export async function rejectRegisterReopen(id, rejection_reason) {
  return api.post(`/api/registers/${id}/reject-reopen`, { rejection_reason })
}

export async function approveRegisterClosure(id) {
  return api.post(`/api/registers/${id}/approve-closure`)
}

export async function rejectRegisterClosure(id, rejection_reason) {
  return api.post(`/api/registers/${id}/reject-closure`, { rejection_reason })
}
