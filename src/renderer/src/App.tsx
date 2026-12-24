import { useCallback, useEffect, useMemo, useState } from 'react'
import { addDays, clockMs, formatDuration, startOfDay } from '../../core/time'
import { todayMs } from '../../core/totals'
import type { Job } from '../../core/types'
import type { Snapshot } from '../../shared/api'
import { api, errorMessage } from './api'
import { AwayDialog } from './components/AwayDialog'
import { BreakBar } from './components/BreakBar'
import { ConfirmDialog } from './components/Dialog'
import { Icon } from './components/Icon'
import { JobCards } from './components/JobCards'
import { JobDialog } from './components/JobDialog'
import { Report } from './components/Report'
import { SettingsDialog } from './components/SettingsDialog'
import { TaskList } from './components/TaskList'
import { TaskPanel } from './components/TaskPanel'
import { AppContext, useNow, type Confirmation, type Panel } from './context'

interface Toast {
  text: string
  isError?: boolean
  undo?: () => void
}

export function App() {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null)
  const [panel, setPanel] = useState<Panel | null>(null)
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null)
  const [toast, setToast] = useState<Toast | null>(null)
  const [editedJob, setEditedJob] = useState<Job | 'new' | null>(null)
  const [showSettings, setShowSettings] = useState(false)
  const [view, setView] = useState<'today' | 'report'>('today')
  const now = useNow()

  const attempt = useCallback(async (action: () => Promise<unknown>) => {
    try {
      await action()
      return true
    } catch (error) {
      setToast({ text: errorMessage(error), isError: true })
      return false
    }
  }, [])

  useEffect(() => {
    const load = (): void => void attempt(async () => setSnapshot(await api.getSnapshot()))
    load()
    return window.bridge.onChange(load)
  }, [attempt])

  useEffect(() => {
    if (toast === null) return
    const timer = setTimeout(() => setToast(null), 8000)
    return () => clearTimeout(timer)
  }, [toast])

  const tasks = snapshot?.tasks
  const complete = useCallback(
    (taskId: number) => {
      const name = tasks?.find((t) => t.id === taskId)?.name ?? 'Task'
      const finish = (confirmed: boolean): void =>
        void attempt(async () => {
          const result = await api.completeTask(taskId, confirmed)
          if (result.status === 'needs-confirmation') {
            setConfirmation({
              title: `Complete ${name}?`,
              body: `These subtasks are still open and will be completed too: ${result.openSubtasks.join(', ')}.`,
              action: 'Complete all',
              onConfirm: () => finish(true)
            })
            return
          }
          setToast({
            text: `${name} completed.`,
            undo: () => void attempt(() => api.undoCompletion(taskId))
          })
        })
      finish(false)
    },
    [tasks, attempt]
  )

  const context = useMemo(
    () =>
      snapshot && {
        snapshot,
        now,
        panel,
        open: setPanel,
        attempt,
        confirm: setConfirmation,
        complete
      },
    [snapshot, now, panel, attempt, complete]
  )
  if (context === null) return null

  return (
    <AppContext value={context}>
      <header className="app-header">
        <h1>{new Intl.DateTimeFormat(undefined, { dateStyle: 'full' }).format(now)}</h1>
        <DayTotal snapshot={context.snapshot} now={now} />
        {context.snapshot.jobs.length > 0 && (
          <nav className="views">
            <button
              type="button"
              aria-current={view === 'today' ? 'page' : undefined}
              onClick={() => setView('today')}
            >
              Today
            </button>
            <button
              type="button"
              aria-current={view === 'report' ? 'page' : undefined}
              onClick={() => {
                setPanel(null)
                setView('report')
              }}
            >
              Report
            </button>
          </nav>
        )}
        <button type="button" onClick={() => setEditedJob('new')}>
          <Icon name="plus" /> New job
        </button>
        {context.snapshot.jobs.length > 0 && (
          <button
            type="button"
            className="primary"
            onClick={() => {
              setView('today')
              setPanel({ kind: 'new-task', jobId: null })
            }}
          >
            <Icon name="plus" /> New task
          </button>
        )}
        <button
          type="button"
          className="icon-button"
          aria-label="Settings"
          title="Settings"
          onClick={() => setShowSettings(true)}
        >
          <Icon name="settings" />
        </button>
      </header>
      <div className="layout">
        <main>
          {context.snapshot.jobs.length === 0 ? (
            <div className="welcome">
              <h2>Start with your jobs</h2>
              <p>
                Add each job you split your time between, with the hours you want to give it. Then
                add tasks to it and start the timer.
              </p>
              <button type="button" className="primary" onClick={() => setEditedJob('new')}>
                Create a job
              </button>
            </div>
          ) : view === 'report' ? (
            <Report />
          ) : (
            <>
              <BreakBar />
              <JobCards onEdit={setEditedJob} />
              <TaskList />
            </>
          )}
        </main>
        <TaskPanel />
      </div>
      {editedJob !== null && (
        <JobDialog
          job={editedJob === 'new' ? null : editedJob}
          onClose={() => setEditedJob(null)}
        />
      )}
      {confirmation && (
        <ConfirmDialog confirmation={confirmation} onClose={() => setConfirmation(null)} />
      )}
      {showSettings && <SettingsDialog onClose={() => setShowSettings(false)} />}
      {context.snapshot.away && <AwayDialog notice={context.snapshot.away} />}
      {toast && (
        <div
          className={`toast ${toast.isError ? 'is-error' : ''}`}
          role={toast.isError ? 'alert' : 'status'}
        >
          {toast.text}
          {toast.undo && (
            <button
              type="button"
              onClick={() => {
                toast.undo?.()
                setToast(null)
              }}
            >
              Undo
            </button>
          )}
          <button
            type="button"
            className="icon-button"
            aria-label="Dismiss"
            onClick={() => setToast(null)}
          >
            <Icon name="close" />
          </button>
        </div>
      )}
    </AppContext>
  )
}

/** The sum of all jobs, plus the time on the clock when simultaneous tasks make them differ. */
function DayTotal({ snapshot, now }: { snapshot: Snapshot; now: number }) {
  const breaks = new Set(snapshot.tasks.filter((t) => t.type === 'break').map((t) => t.id))
  const work = snapshot.entries.filter((e) => !breaks.has(e.taskId))
  const today = startOfDay(now)
  const sum = formatDuration(todayMs(work, now))
  const clock = formatDuration(clockMs(work, today, addDays(today, 1), now))
  return (
    <p className="day-total">
      <strong>{sum}</strong> worked today
      {clock !== sum && <span className="secondary"> · {clock} on the clock</span>}
    </p>
  )
}
