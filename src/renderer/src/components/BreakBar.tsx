import { formatClock, formatDuration, MINUTE } from '../../../core/time'
import type { Task, TimeEntry } from '../../../core/types'
import { api } from '../api'
import { useApp } from '../context'
import { Icon } from './Icon'

/** Starts breaks, shows the one in progress and offers to resume what it interrupted. */
export function BreakBar() {
  const { snapshot, open, attempt } = useApp()
  const breaks = snapshot.tasks.filter((t) => t.type === 'break')
  const entry = snapshot.entries.find(
    (e) => e.endedAt === null && breaks.some((b) => b.id === e.taskId)
  )
  const current = breaks.find((b) => b.id === entry?.taskId)

  if (entry && current) return <BreakInProgress task={current} entry={entry} />
  return (
    <>
      {snapshot.resumable.length > 0 && (
        <section className="notice" aria-label="After the break">
          <span>The break is over.</span>
          <ResumeButton />
          <button type="button" onClick={() => void attempt(() => api.dismissResume())}>
            Not now
          </button>
        </section>
      )}
      <section className="break-bar" aria-label="Breaks">
        <span className="secondary">Take a break</span>
        {breaks.map((task) => (
          <span key={task.id} className="split-button">
            <button
              type="button"
              aria-label={`Start ${task.name}`}
              onClick={() => void attempt(() => api.startTask(task.id))}
            >
              {task.name}
              {task.expectedMinutes !== null && (
                <span className="secondary">{formatDuration(task.expectedMinutes * MINUTE)}</span>
              )}
            </button>
            <button
              type="button"
              className="icon-button"
              aria-label={`Edit ${task.name}`}
              title="Edit break"
              onClick={() => open({ kind: 'task', id: task.id })}
            >
              <Icon name="edit" />
            </button>
          </span>
        ))}
        <button type="button" className="quiet" onClick={() => open({ kind: 'new-break' })}>
          <Icon name="plus" /> New break
        </button>
      </section>
    </>
  )
}

function BreakInProgress({ task, entry }: { task: Task; entry: TimeEntry }) {
  const { snapshot, now, open, attempt } = useApp()
  const elapsed = Math.max(0, now - entry.startedAt)
  const left = task.expectedMinutes === null ? null : task.expectedMinutes * MINUTE - elapsed
  const isOver = left !== null && left <= 0
  return (
    <section className={`notice ${isOver ? 'warning' : ''}`} aria-label="Break in progress">
      <button type="button" className="text" onClick={() => open({ kind: 'task', id: task.id })}>
        <strong>{task.name}</strong>
      </button>
      <span className="clock">
        {left === null
          ? formatClock(elapsed)
          : isOver
            ? `${formatClock(-left)} over`
            : `${formatClock(left + 999)} left`}
      </span>
      {snapshot.resumable.length > 0 && <ResumeButton />}
      <button type="button" onClick={() => void attempt(() => api.pauseTask(task.id))}>
        End break
      </button>
    </section>
  )
}

function ResumeButton() {
  const { snapshot, attempt } = useApp()
  const names = snapshot.resumable.map((id) => snapshot.tasks.find((t) => t.id === id)?.name)
  return (
    <button
      type="button"
      className="primary"
      onClick={() => void attempt(() => api.resumeAfterBreak())}
    >
      <Icon name="play" /> <span className="ellipsis">Resume {names.join(' and ')}</span>
    </button>
  )
}
