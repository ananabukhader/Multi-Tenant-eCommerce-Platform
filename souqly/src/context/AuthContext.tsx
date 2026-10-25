import { createContext, useCallback, useContext, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import type { MerchantSession } from '@/types'
import { authService } from '@/services/api'
import type { RegisterPayload } from '@/services/api'
import { getSession } from '@/services/session'

interface AuthApi {
  session: MerchantSession | null
  login: (email: string, password: string) => Promise<MerchantSession>
  register: (payload: RegisterPayload) => Promise<MerchantSession>
  logout: () => void
}

const AuthContext = createContext<AuthApi | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<MerchantSession | null>(getSession)

  const login = useCallback(async (email: string, password: string) => {
    const s = await authService.login(email, password)
    setSession(s)
    return s
  }, [])

  const register = useCallback(async (payload: RegisterPayload) => {
    const s = await authService.register(payload)
    setSession(s)
    return s
  }, [])

  const logout = useCallback(() => {
    authService.logout()
    setSession(null)
  }, [])

  const value = useMemo(() => ({ session, login, register, logout }), [session, login, register, logout])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
