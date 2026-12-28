import { useState, type FormEvent } from 'react'
import { goalProgress } from '../../../core/goals'
import { formatClock, formatDuration, MINUTE } from '../../../core/time'
import { sortTasks, subtasksOf } from '../../../core/timer'
import { entriesOf, todayMs, totalMs } from '../../../core/totals'
import type { Task } from '../../../core/types'
import type { TaskInput } from '../../../shared/api'
import { api } from '../api'
import { jobStyle } from '../colors'
import { useApp } from '../context'
import { GoalProgressView } from './GoalMeter'
import { Icon } from './Icon'
import { Notes } from './Notes'
import { SessionList } from './SessionList'
import { TaskForm, toInput } from './TaskForm'
import { TaskRow } from './TaskList'
import { TimerButton } from './TimerButton'

const EMPTY: TaskInput = {
  id: null,
  type: 'work',
  jobId: null,
  parentId: null,
  name: '',
  expectedMinutes: null,
  dailyGoalMin: null,
  weeklyGoalMin: null,
  simultaneous: false,
  links: []
}

/** The side panel: the details of a task, or the form for a new one. */
export function TaskPanel() {
  const { snapshot, panel, open } = useApp()
  if (panel === null) return null
  if (panel.kind === 'task') {
    const task = snapshot.tasks.find((t) => t.id === panel.id)
    return task ? <TaskDetails key={task.id} task={task} /> : null
  }

  const isBreak = panel.kind === 'new-break'
  const initial: TaskInput = isBreak
    ? { ...EMPTY, type: 'break' }
    : { ...EMPTY, jobId: panel.jobId ?? snapshot.jobs[0]?.id ?? null }
  return (
    <aside className="panel" aria-label={isBreak ? 'New break' : 'New task'}>
      <PanelHeader title={isBreak ? 'New break' : 'New task'} />
      <TaskForm
        key={`${panel.kind}-${initial.jobId}`}
        initial={initial}
        onSaved={(id) => open(isBreak ? null : { kind: 'task', id })}
        onCancel={() => open(null)}
      />
    </aside>
  )
}

function PanelHeader({ title }: { title: string }) {
  const { open } = useApp()
  return (
    <header className="panel-header">
      <h2>{title}</h2>
      <button
        type="button"
        className="icon-button"
        aria-label="Close panel"
        title="Close"
        onClick={() => open(null)}
      >
        <Icon name="close" />
      </button>
    </header>
  )
}

function TaskDetails({ task }: { task: Task }) {
  const { snapshot, now, open, attempt, confirm, complete } = useApp()
  const job = snapshot.jobs.find((j) => j.id === task.jobId)
  const parent = snapshot.tasks.find((t) => t.id === task.parentId)
  const links = snapshot.links.filter((l) => l.taskId === task.id)
  const total = totalMs(task, snapshot.tasks, snapshot.closedMs, snapshot.entries, now)
  const today = todayMs(entriesOf(task, snapshot.tasks, snapshot.entries), now)
  const done = task.completedAt !== null

  return (
    <aside className="panel" style={jobStyle(job?.color)} aria-label={`Details of ${task.name}`}>
      <PanelHeader title={task.name} />
      {parent && (
        <button
          type="button"
          className="quiet"
          onClick={() => open({ kind: 'task', id: parent.id })}
        >
          <Icon name="left" /> {parent.name}
        </button>
      )}
      <div className="panel-timer">
        <span className="big-clock">{formatClock(total)}</span>
        <span className="secondary">
          {task.expectedMinutes !== null &&
            `of ${formatDuration(task.expectedMinutes * MINUTE)} · `}
          {formatDuration(today)} today
        </span>
        <div className="panel-controls">
          {!done && <TimerButton task={task} large />}
          {task.type === 'work' &&
            (done ? (
              <button type="button" onClick={() => void attempt(() => api.undoCompletion(task.id))}>
                Reopen
              </button>
            ) : (
              <button type="button" onClick={() => complete(task.id)}>
                <Icon name="check" /> Complete
              </button>
            ))}
          {!done && (
            <>
              <button
                type="button"
                className="icon-button push"
                aria-label="Move up"
                title="Move up"
                onClick={() => void attempt(() => api.moveTask(task.id, 'up'))}
              >
                <Icon name="up" />
              </button>
              <button
                type="button"
                className="icon-button"
                aria-label="Move down"
                title="Move down"
                onClick={() => void attempt(() => api.moveTask(task.id, 'down'))}
              >
                <Icon name="down" />
              </button>
            </>
          )}
        </div>
      </div>
      {task.type === 'work' && <Notes task={task} />}
      {job && (task.dailyGoalMin !== null || task.weeklyGoalMin !== null) && (
        <section className="panel-section">
          <h3>Goals</h3>
          <GoalProgressView
            progress={goalProgress(
              task,
              job.weekdays,
              entriesOf(task, snapshot.tasks, snapshot.entries),
              now
            )}
          />
        </section>
      )}
      {task.type === 'work' && parent === undefined && <Subtasks task={task} />}
      <SessionList task={task} />
      <section className="panel-section">
        <h3>Details</h3>
        <TaskForm
          initial={toInput(
            task,
            links.map(({ url, title }) => ({ url, title }))
          )}
          onSaved={() => {}}
        />
      </section>
      <button
        type="button"
        className="danger"
        onClick={() =>
          confirm({
            title: `Delete ${task.name}?`,
            body: `This also deletes its subtasks and ${formatDuration(total)} of recorded time. It can't be undone.`,
            action: 'Delete',
            danger: true,
            onConfirm: () => {
              void attempt(() => api.deleteTask(task.id)).then((ok) => ok && open(null))
            }
          })
        }
      >
        Delete {task.type === 'break' ? 'break' : 'task'}
      </button>
    </aside>
  )
}

function Subtasks({ task }: { task: Task }) {
  const { snapshot, attempt } = useApp()
  const [name, setName] = useState('')
  const subtasks = sortTasks(subtasksOf(snapshot.tasks, task.id))

  function add(event: FormEvent): void {
    event.preventDefault()
    if (name.trim() === '') return
    void attempt(() => api.saveTask({ ...EMPTY, jobId: task.jobId, parentId: task.id, name })).then(
      (ok) => ok && setName('')
    )
  }

  if (task.completedAt !== null && subtasks.length === 0) return null
  return (
    <section className="panel-section">
      <h3>Subtasks</h3>
      <ul className="tasks">
        {subtasks.map((subtask) => (
          <li key={subtask.id}>
            <TaskRow task={subtask} />
          </li>
        ))}
      </ul>
      {task.completedAt === null && (
        <form className="quick-add" onSubmit={add}>
          <input
            aria-label="New subtask"
            placeholder="New subtask"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <button disabled={name.trim() === ''}>Add</button>
        </form>
      )}
    </section>
  )
}
