import { useCallback, useState } from 'react'

const KEY = 'souqly.recently-viewed'
const MAX = 8

function read(): string[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]') as string[]
  } catch {
    return []
  }
}

export function useRecentlyViewed() {
  const [ids, setIds] = useState<string[]>(read)
  const track = useCallback((productId: string) => {
    setIds((prev) => {
      const next = [productId, ...prev.filter((id) => id !== productId)].slice(0, MAX)
      try {
        localStorage.setItem(KEY, JSON.stringify(next))
      } catch {
        /* ignore */
      }
      return next
    })
  }, [])
  return { ids, track }
}
