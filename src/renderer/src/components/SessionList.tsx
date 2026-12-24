import { useEffect, useState, type FormEvent } from 'react'
import { formatClock, formatDuration, MINUTE, startOfDay } from '../../../core/time'
import type { EndReason, Task, TimeEntry } from '../../../core/types'
import { api, errorMessage } from '../api'
import { useApp } from '../context'
import { Field } from './fields'
import { Icon } from './Icon'

const REASONS: Partial<Record<EndReason, string>> = {
  break: 'ended by a break',
  idle: 'ended when you went idle',
  sleep: 'ended when the computer slept',
  crash: 'ended when the app closed'
}

const time = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' })
const day = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short' })

/** A timestamp in the format of `<input type="datetime-local">`. */
function toInput(at: number): string {
  const date = new Date(at)
  const pad = (n: number): string => String(n).padStart(2, '0')
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
  )
}

/** Keeps the original timestamp, milliseconds included, unless the user changed the field. */
function fromInput(value: string, original: number | null): number | null {
  if (value === '') return null
  return original !== null && toInput(original) === value ? original : new Date(value).getTime()
}

export function SessionList({ task }: { task: Task }) {
  const { snapshot, now, attempt, confirm } = useApp()
  const [entries, setEntries] = useState<TimeEntry[]>([])
  const [editing, setEditing] = useState<number | 'new' | null>(null)

  useEffect(() => {
    let current = true
    void attempt(async () => {
      const result = await api.listEntries(task.id)
      if (current) setEntries(result)
    })
    return () => {
      current = false
    }
    // A new snapshot means that something changed.
  }, [task.id, snapshot, attempt])

  const describe = (e: TimeEntry): string => {
    const start = `${day.format(e.startedAt)}, ${time.format(e.startedAt)}`
    if (e.endedAt === null) return `${start} – now`
    const sameDay = startOfDay(e.startedAt) === startOfDay(e.endedAt)
    return `${start} – ${sameDay ? '' : `${day.format(e.endedAt)}, `}${time.format(e.endedAt)}`
  }
  const note = (e: TimeEntry): string =>
    [
      e.taskId !== task.id && snapshot.tasks.find((t) => t.id === e.taskId)?.name,
      e.endReason && REASONS[e.endReason],
      e.edited && 'edited'
    ]
      .filter(Boolean)
      .join(' · ')

  return (
    <section className="panel-section">
      <header>
        <h3>Sessions</h3>
        <button type="button" className="quiet" onClick={() => setEditing('new')}>
          <Icon name="plus" /> Add session
        </button>
      </header>
      {editing === 'new' && (
        <SessionForm taskId={task.id} entry={null} onClose={() => setEditing(null)} />
      )}
      {entries.length === 0 && editing !== 'new' && (
        <p className="empty">Start the timer, or add time you forgot to track.</p>
      )}
      <ul className="sessions">
        {entries.map((e) =>
          editing === e.id ? (
            <li key={e.id}>
              <SessionForm taskId={e.taskId} entry={e} onClose={() => setEditing(null)} />
            </li>
          ) : (
            <li key={e.id} className={`session ${e.endedAt === null ? 'running' : ''}`}>
              <span>
                {describe(e)}
                {note(e) && <span className="secondary block">{note(e)}</span>}
              </span>
              <span className="clock">
                {e.endedAt === null
                  ? formatClock(now - e.startedAt)
                  : e.endedAt - e.startedAt < MINUTE
                    ? '<1min'
                    : formatDuration(e.endedAt - e.startedAt)}
              </span>
              <button
                type="button"
                className="icon-button"
                aria-label={`Edit session of ${describe(e)}`}
                title="Edit"
                onClick={() => setEditing(e.id)}
              >
                <Icon name="edit" />
              </button>
              <button
                type="button"
                className="icon-button"
                aria-label={`Delete session of ${describe(e)}`}
                title="Delete"
                onClick={() =>
                  confirm({
                    title: 'Delete this session?',
                    body: `${describe(e)} will no longer count towards any total. It can't be undone.`,
                    action: 'Delete session',
                    danger: true,
                    onConfirm: () => void attempt(() => api.deleteEntry(e.id))
                  })
                }
              >
                <Icon name="close" />
              </button>
            </li>
          )
        )}
      </ul>
    </section>
  )
}

interface SessionFormProps {
  taskId: number
  entry: TimeEntry | null
  onClose: () => void
}

function SessionForm({ taskId, entry, onClose }: SessionFormProps) {
  const [start, setStart] = useState(() => {
    const thisMinute = Math.floor(Date.now() / MINUTE) * MINUTE
    return toInput(entry?.startedAt ?? thisMinute - 60 * MINUTE)
  })
  const [end, setEnd] = useState(() => {
    if (entry) return entry.endedAt === null ? '' : toInput(entry.endedAt)
    return toInput(Math.floor(Date.now() / MINUTE) * MINUTE)
  })
  const [error, setError] = useState<string | null>(null)
  const running = entry !== null && entry.endedAt === null

  async function save(event: FormEvent): Promise<void> {
    event.preventDefault()
    const startedAt = fromInput(start, entry?.startedAt ?? null)
    if (startedAt === null) return setError('Fill in the start.')
    try {
      await api.saveEntry({
        id: entry?.id ?? null,
        taskId,
        startedAt,
        endedAt: fromInput(end, entry?.endedAt ?? null)
      })
      onClose()
    } catch (e) {
      setError(errorMessage(e))
    }
  }

  return (
    <form className="session-form" onSubmit={(e) => void save(e)}>
      <Field label="Start">
        <input
          type="datetime-local"
          step="1"
          value={start}
          onChange={(e) => setStart(e.target.value)}
        />
      </Field>
      <Field label="End" hint={running ? 'Leave empty to keep the timer running.' : undefined}>
        <input
          type="datetime-local"
          step="1"
          value={end}
          onChange={(e) => setEnd(e.target.value)}
        />
      </Field>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="actions">
        <button type="button" onClick={onClose}>
          Cancel
        </button>
        <button className="primary">Save session</button>
      </div>
    </form>
  )
}
