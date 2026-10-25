/**
 * Thin HTTP client for the future NestJS backend.
 * Today every service in `api.ts` resolves against the in-memory mock database.
 * To go live, swap a service body for a call such as `http<Product[]>('/products')`.
 */
import { getSession } from './session'

export const API_BASE_URL: string = import.meta.env.VITE_API_URL ?? '/api'

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
    this.name = 'ApiError'
  }
}

export async function http<T>(path: string, init: RequestInit = {}): Promise<T> {
  const session = getSession()
  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(session ? { Authorization: `Bearer ${session.token}` } : {}),
      ...init.headers,
    },
  })
  if (!res.ok) throw new ApiError(res.status, (await res.text()) || res.statusText)
  return res.json() as Promise<T>
}

/** Simulated network latency for the mock layer. */
export const latency = (ms = 280) => new Promise<void>((r) => setTimeout(r, ms + Math.random() * 180))
