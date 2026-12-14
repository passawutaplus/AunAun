import * as React from 'react'
import { HttpErrorPage } from '@/components/HttpErrorPage'
import { captureException } from '@/lib/errorMonitoring'
import { isChunkLoadError, isReloadPending } from '@/lib/lazyWithRetry'
import { isRedesignEnabled } from '@/redesign/flag'
import { isRedesignPath } from '@/redesign/routes'
import { CrashPage } from '@/redesign/shell/CrashPage'

type Props = { children: React.ReactNode }

type State = { hasError: boolean; message?: string; reloading?: boolean }

const CHUNK_RELOAD_KEY = 'aplus1_chunk_reload'

/** Pages of the new design get its crash page. This sits above the router's pages, so it reads the address bar. */
const newLook = () => isRedesignEnabled() && isRedesignPath(window.location.pathname)

export class ErrorBoundary extends React.Component<Props, State> {
  state: State = { hasError: false }

  static getDerivedStateFromError(error: Error): State {
    // The page is already reloading onto the new build: errors from cancelled imports are not crashes.
    if (isReloadPending()) return { hasError: true, message: error.message, reloading: true }
    if (isChunkLoadError(error)) {
      try {
        if (!sessionStorage.getItem(CHUNK_RELOAD_KEY)) {
          sessionStorage.setItem(CHUNK_RELOAD_KEY, '1')
          window.location.reload()
          return { hasError: true, message: error.message, reloading: true }
        }
      } catch {
        /* show error page */
      }
    }
    return { hasError: true, message: error.message }
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    if (isReloadPending()) return
    console.error('[ErrorBoundary]', error, info.componentStack)
    captureException(error, { boundary: 'app', componentStack: info.componentStack ?? '' })
  }

  render() {
    if (this.state.reloading) {
      if (newLook()) return <CrashPage reloading />
      return (
        <div className="min-h-screen flex items-center justify-center bg-background text-sm text-muted-foreground">
          กำลังโหลดเวอร์ชันใหม่…
        </div>
      )
    }
    if (this.state.hasError) {
      if (newLook()) return <CrashPage message={this.state.message} />
      return (
        <HttpErrorPage
          kind="500"
          errorMessage={this.state.message}
        />
      )
    }
    return this.props.children
  }
}
