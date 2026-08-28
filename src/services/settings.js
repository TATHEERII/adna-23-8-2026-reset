import { api } from './api.js'

export async function getSettings() {
  return api.get('/api/settings')
}

export async function updateSettings(data) {
  return api.put('/api/settings', data)
}

export async function getJoinCodes() {
  return api.get('/api/settings/join-codes')
}

export async function createJoinCode() {
  return api.post('/api/settings/join-codes')
}
