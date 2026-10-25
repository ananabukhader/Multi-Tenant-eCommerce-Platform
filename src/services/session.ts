import type { MerchantSession } from '@/types'

const KEY = 'souqly.merchant-session'

export function getSession(): MerchantSession | null {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? (JSON.parse(raw) as MerchantSession) : null
  } catch {
    return null
  }
}

export function saveSession(session: MerchantSession) {
  try {
    localStorage.setItem(KEY, JSON.stringify(session))
  } catch {
    /* storage unavailable — session lives in memory only */
  }
}

export function clearSession() {
  try {
    localStorage.removeItem(KEY)
  } catch {
    /* ignore */
  }
}
