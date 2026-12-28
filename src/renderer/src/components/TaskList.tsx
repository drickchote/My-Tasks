import { useState } from 'react'
import { formatClock, formatDuration, MINUTE, startOfDay } from '../../../core/time'
import { sortTasks, subtasksOf } from '../../../core/timer'
import { entriesOf, todayMs, totalMs } from '../../../core/totals'
import type { Job, Task } from '../../../core/types'
import { api } from '../api'
import { jobStyle } from '../colors'
import { useApp } from '../context'
import { Icon } from './Icon'
import { TimerButton, useIsRunning } from './TimerButton'

export function TaskList() {
  const { snapshot } = useApp()
  return (
    <div className="task-groups">
      {snapshot.jobs.map((job) => (
        <JobTasks key={job.id} job={job} />
      ))}
    </div>
  )
}

function JobTasks({ job }: { job: Job }) {
  const { snapshot, now, open } = useApp()
  const [showOld, setShowOld] = useState(false)
  const all = sortTasks(snapshot.tasks.filter((t) => t.jobId === job.id && t.parentId === null))
  const isOld = (t: Task): boolean => t.completedAt !== null && t.completedAt < startOfDay(now)
  const oldCount = all.filter(isOld).length
  const shown = showOld ? all : all.filter((t) => !isOld(t))
  return (
    <section style={jobStyle(job.color)} aria-label={`${job.name} tasks`}>
      <header className="group-header">
        <h2>
          <span className="dot" />
          {job.name}
        </h2>
        <button
          type="button"
          className="quiet"
          onClick={() => open({ kind: 'new-task', jobId: job.id })}
        >
          <Icon name="plus" /> Add task
        </button>
      </header>
      {shown.length === 0 && <p className="empty">No tasks to do.</p>}
      <ul className="tasks">
        {shown.map((task) => (
          <TaskItem key={task.id} task={task} />
        ))}
      </ul>
      {oldCount > 0 && (
        <button type="button" className="quiet" onClick={() => setShowOld(!showOld)}>
          {showOld ? 'Hide' : 'Show'} {oldCount} completed before today
        </button>
      )}
    </section>
  )
}

function TaskItem({ task }: { task: Task }) {
  const { snapshot } = useApp()
  const [expanded, setExpanded] = useState(task.completedAt === null)
  const subtasks = sortTasks(subtasksOf(snapshot.tasks, task.id))
  return (
    <li>
      <TaskRow
        task={task}
        expanded={subtasks.length > 0 ? expanded : undefined}
        onToggle={() => setExpanded(!expanded)}
      />
      {expanded && subtasks.length > 0 && (
        <ul className="tasks subtasks">
          {subtasks.map((subtask) => (
            <li key={subtask.id}>
              <TaskRow task={subtask} />
            </li>
          ))}
        </ul>
      )}
    </li>
  )
}

interface TaskRowProps {
  task: Task
  /** Undefined when there is nothing to expand. */
  expanded?: boolean
  onToggle?: () => void
}

export function TaskRow({ task, expanded, onToggle }: TaskRowProps) {
  const { snapshot, now, panel, open, attempt, complete } = useApp()
  const running = useIsRunning(task)
  const done = task.completedAt !== null
  const total = totalMs(task, snapshot.tasks, snapshot.closedMs, snapshot.entries, now)
  const today = todayMs(entriesOf(task, snapshot.tasks, snapshot.entries), now)
  const over = task.expectedMinutes !== null && total > task.expectedMinutes * MINUTE
  const links = snapshot.links.filter((l) => l.taskId === task.id)
  const selected = panel?.kind === 'task' && panel.id === task.id
  return (
    <div
      className={['task-row', running && 'running', done && 'done', selected && 'selected']
        .filter(Boolean)
        .join(' ')}
      onClick={() => open({ kind: 'task', id: task.id })}
    >
      {expanded === undefined ? (
        <span className="toggle-space" />
      ) : (
        <button
          type="button"
          className={`toggle ${expanded ? 'open' : ''}`}
          aria-expanded={expanded}
          aria-label={`Subtasks of ${task.name}`}
          onClick={(event) => {
            event.stopPropagation()
            onToggle?.()
          }}
        >
          <Icon name="chevron" />
        </button>
      )}
      <input
        type="checkbox"
        checked={done}
        aria-label={`Complete ${task.name}`}
        onClick={(event) => event.stopPropagation()}
        onChange={() =>
          done ? void attempt(() => api.undoCompletion(task.id)) : complete(task.id)
        }
      />
      <button type="button" className="task-name">
        {task.name}
      </button>
      {task.simultaneous && task.parentId === null && (
        <span className="badge" title="Can run alongside other simultaneous tasks">
          <Icon name="parallel" />
        </span>
      )}
      {task.notes !== '' && (
        <span className="badge" role="img" aria-label="Has notes" title={task.notes}>
          <Icon name="note" />
        </span>
      )}
      {links.map((link) => (
        <a
          key={link.id}
          className="badge"
          href={link.url}
          target="_blank"
          rel="noreferrer"
          title={link.title || link.url}
          aria-label={`Open ${link.title || link.url}`}
          onClick={(event) => event.stopPropagation()}
        >
          <Icon name="link" />
        </a>
      ))}
      <span className="times">
        {running ? (
          <strong className="clock">{formatClock(total)}</strong>
        ) : (
          <span>{formatDuration(total)}</span>
        )}
        {task.expectedMinutes !== null && (
          <span className={over ? 'over' : 'secondary'}>
            {' '}
            of {formatDuration(task.expectedMinutes * MINUTE)}
          </span>
        )}
        <span className="secondary today">
          {today >= MINUTE && `${formatDuration(today)} today`}
        </span>
      </span>
      <TimerButton task={task} />
    </div>
  )
}
