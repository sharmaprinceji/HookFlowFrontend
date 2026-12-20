const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api/v1').replace(/\/+$/, '')
const SESSION_HINT_KEY = 'hookflow.session'

let accessToken = null
let refreshPromise = null

export class ApiError extends Error {
  constructor(message, status) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

export function setAccessToken(token) {
  accessToken = token
  window.localStorage.setItem(SESSION_HINT_KEY, '1')
}

export function clearAccessToken() {
  accessToken = null
}

export function clearSessionHint() {
  window.localStorage.removeItem(SESSION_HINT_KEY)
}

export function hasSessionHint() {
  return window.localStorage.getItem(SESSION_HINT_KEY) === '1'
}

async function readResponse(response, allowHttpErrors = false) {
  const text = await response.text()
  let payload = {}

  if (text) {
    try {
      payload = JSON.parse(text)
    } catch {
      payload = { message: text }
    }
  }

  if (!response.ok && !allowHttpErrors) {
    throw new ApiError(payload.message || `Request failed (${response.status})`, response.status)
  }

  return payload
}

async function send(path, options = {}) {
  const headers = new Headers(options.headers || {})
  if (options.body !== undefined) headers.set('Content-Type', 'application/json')
  if (options.auth !== false && accessToken) headers.set('Authorization', `Bearer ${accessToken}`)

  try {
    return await fetch(`${API_BASE_URL}${path}`, {
      method: options.method || 'GET',
      headers,
      credentials: 'include',
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    })
  } catch {
    throw new ApiError(`Could not connect to the Hookflow API at ${API_BASE_URL}. Check that the backend is running and the URL is correct.`)
  }
}

export async function refreshAccessToken() {
  if (refreshPromise) return refreshPromise

  refreshPromise = (async () => {
    const response = await send('/auth/refresh', { method: 'POST', auth: false })
    // The backend reports a missing refresh cookie as a validation error (400).
    if (response.status === 400 || response.status === 401) {
      clearAccessToken()
      clearSessionHint()
      return null
    }

    const result = await readResponse(response)
    const token = result.data?.tokens?.accessToken
    if (!token) throw new ApiError('The API did not return an access token.')

    setAccessToken(token)
    return token
  })()

  try {
    return await refreshPromise
  } finally {
    refreshPromise = null
  }
}

export async function apiRequest(path, options = {}) {
  let response = await send(path, options)

  if (options.auth !== false && response.status === 401) {
    const token = await refreshAccessToken()
    if (token) response = await send(path, options)
  }

  return readResponse(response, options.allowHttpErrors)
}
