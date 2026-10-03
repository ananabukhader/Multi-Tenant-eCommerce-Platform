import { Component } from 'react'
import type { ErrorInfo, ReactNode } from 'react'
import { t } from '@/i18n'

interface State {
  error: Error | null
}

/** Shows the error on screen instead of a blank page, with a way to recover. */
export class AppErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Souqly crashed:', error, info.componentStack)
  }

  resetData = () => {
    try {
      Object.keys(localStorage).filter((k) => k.startsWith('souqly.')).forEach((k) => localStorage.removeItem(k))
    } catch {
      /* ignore */
    }
    window.location.href = '/'
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24, fontFamily: 'system-ui, sans-serif', background: '#fafaf9' }}>
        <div style={{ maxWidth: 560, width: '100%', background: '#fff', border: '1px solid #e8e6e3', borderRadius: 20, padding: 28 }}>
          <h1 style={{ fontSize: 20, margin: 0 }}>{t("The app hit an error")}</h1>
          <p style={{ color: '#6b6b73', fontSize: 14, marginTop: 8 }}>
            {t("Resetting the saved demo data usually fixes this. If it doesn’t, copy the message below.")}
          </p>
          <pre style={{ background: '#f5f5f4', borderRadius: 12, padding: 14, fontSize: 12, whiteSpace: 'pre-wrap', color: '#b91c1c', overflow: 'auto', maxHeight: 220 }}>
            {this.state.error.message}
          </pre>
          <div style={{ display: 'flex', gap: 8, marginTop: 16 }}>
            <button onClick={this.resetData} style={{ background: '#3f3bbd', color: '#fff', border: 0, borderRadius: 10, padding: '10px 16px', fontWeight: 600, cursor: 'pointer' }}>
              {t("Reset demo data and reload")}
            </button>
            <button onClick={() => window.location.reload()} style={{ background: '#fff', border: '1px solid #e8e6e3', borderRadius: 10, padding: '10px 16px', cursor: 'pointer' }}>
              {t("Reload")}
            </button>
          </div>
        </div>
      </div>
    )
  }
}
