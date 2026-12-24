import { createContext, use, useEffect, useState } from 'react'
import type { Snapshot } from '../../shared/api'

/** What the side panel shows. */
export type Panel =
  | { kind: 'task'; id: number }
  | { kind: 'new-task'; jobId: number | null }
  | { kind: 'new-break' }

export interface Confirmation {
  title: string
  body: string
  action: string
  danger?: boolean
  onConfirm: () => void
}

export interface AppContext {
  snapshot: Snapshot
  now: number
  panel: Panel | null
  open: (panel: Panel | null) => void
  /** Runs an action and shows its error, if any. Resolves to whether it worked. */
  attempt: (action: () => Promise<unknown>) => Promise<boolean>
  confirm: (confirmation: Confirmation) => void
  complete: (taskId: number) => void
}

export const AppContext = createContext<AppContext | null>(null)

export function useApp(): AppContext {
  const app = use(AppContext)
  if (app === null) throw new Error('useApp needs an AppContext')
  return app
}

/** The current time, refreshed every second. Only redraws: elapsed time comes from timestamps. */
export function useNow(): number {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  return now
}
