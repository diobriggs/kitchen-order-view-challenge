import type { Order } from '../types'

const API_BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3001/api'
const REQUEST_TIMEOUT_MS = 8000

/** Sends a request and returns its JSON. Throws an Error with a displayable message on any failure. */
async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  // A request that never answers would otherwise stop polling forever.
  const controller = new AbortController()
  const abort = () => controller.abort()
  const timer = setTimeout(abort, REQUEST_TIMEOUT_MS)
  options.signal?.addEventListener('abort', abort)

  try {
    let response: Response
    try {
      response = await fetch(`${API_BASE_URL}${path}`, { ...options, signal: controller.signal })
    } catch {
      throw new Error('Cannot reach the server')
    }

    const body = await response.json().catch(() => null)
    if (!response.ok) {
      throw new Error(body?.error ?? `Server error (${response.status})`)
    }
    if (body === null) {
      throw new Error('The server sent an unreadable response')
    }
    return body as T
  } finally {
    clearTimeout(timer)
    options.signal?.removeEventListener('abort', abort)
  }
}

export function getOrders(signal?: AbortSignal): Promise<Order[]> {
  return request<Order[]>('/orders', { signal, cache: 'no-store' })
}

export function updateOrderStatus(orderId: string, status: Order['status']): Promise<Order> {
  return request<Order>(`/orders/${encodeURIComponent(orderId)}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status })
  })
}
