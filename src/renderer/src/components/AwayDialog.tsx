import { useState } from 'react'
import type { AwayChoice } from '../../../core/away'
import { formatDuration } from '../../../core/time'
import type { AwayNotice } from '../../../shared/api'
import { api, errorMessage } from '../api'
import { useApp } from '../context'
import { formatNear, fromInput, toInput } from '../dates'
import { Dialog } from './Dialog'
import { Field } from './fields'

/** Corrects timers that ran while nobody was working. It has to be answered. */
export function AwayDialog({ notice }: { notice: AwayNotice }) {
  const { snapshot, now } = useApp()
  const [other, setOther] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const since = formatNear(notice.since, now)
  const plural = notice.sessions.length > 1
  const title = {
    idle: `No activity since ${since}`,
    sleep: `The computer went to sleep at ${since}`,
    crash: `My Tasks stopped running at ${since}`
  }[notice.kind]

  function resolve(choice: AwayChoice): void {
    setError(null)
    api.resolveAway(choice).catch((e: unknown) => setError(errorMessage(e)))
  }

  return (
    <Dialog title={title}>
      <p>{plural ? 'These timers were' : 'This timer was'} still running:</p>
      <ul className="away-sessions">
        {notice.sessions.map(({ taskId, startedAt }) => (
          <li key={taskId}>
            <strong>{snapshot.tasks.find((t) => t.id === taskId)?.name}</strong>
            <span className="secondary"> since {formatNear(startedAt, now)}</span>
          </li>
        ))}
      </ul>
      <div className="choices">
        <button
          type="button"
          className="primary"
          onClick={() => resolve({ action: 'discard', resume: true })}
        >
          Remove this time and continue now
        </button>
        <button type="button" onClick={() => resolve({ action: 'discard', resume: false })}>
          End at {since}
        </button>
        <button type="button" onClick={() => resolve({ action: 'keep' })}>
          Keep the {formatDuration(now - notice.since)}, I was working
        </button>
        {other === null ? (
          <button type="button" onClick={() => setOther(toInput(notice.since))}>
            End at another time…
          </button>
        ) : (
          <form
            className="session-form"
            onSubmit={(event) => {
              event.preventDefault()
              resolve({ action: 'end-at', at: fromInput(other, notice.since) ?? NaN })
            }}
          >
            <Field label="I stopped at">
              <input
                autoFocus
                type="datetime-local"
                step="1"
                value={other}
                onChange={(e) => setOther(e.target.value)}
              />
            </Field>
            <div className="actions">
              <button className="primary">End at this time</button>
            </div>
          </form>
        )}
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </Dialog>
  )
}
