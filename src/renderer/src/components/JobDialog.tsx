import { useState, type FormEvent } from 'react'
import { formatDuration } from '../../../core/time'
import { totalMs } from '../../../core/totals'
import type { Job, Weekday } from '../../../core/types'
import { api, errorMessage } from '../api'
import { JOB_COLORS, jobStyle } from '../colors'
import { useApp } from '../context'
import { Dialog } from './Dialog'
import { Field, GoalFields } from './fields'

const WEEKDAYS: [Weekday, string][] = [
  [1, 'Mon'],
  [2, 'Tue'],
  [3, 'Wed'],
  [4, 'Thu'],
  [5, 'Fri'],
  [6, 'Sat'],
  [7, 'Sun']
]

/** Creates a job, or edits the given one. */
export function JobDialog({ job, onClose }: { job: Job | null; onClose: () => void }) {
  const { snapshot, now, attempt, confirm } = useApp()
  const [draft, setDraft] = useState<Omit<Job, 'id'>>(() => {
    if (job !== null) return job
    const free = JOB_COLORS.find((c) => !snapshot.jobs.some((j) => j.color === c.light))
    return {
      name: '',
      color: (free ?? JOB_COLORS[0]).light,
      dailyGoalMin: null,
      weeklyGoalMin: null,
      weekdays: [1, 2, 3, 4, 5]
    }
  })
  const [error, setError] = useState<string | null>(null)

  async function save(event: FormEvent): Promise<void> {
    event.preventDefault()
    try {
      await api.saveJob({ ...draft, id: job?.id ?? null })
      onClose()
    } catch (e) {
      setError(errorMessage(e))
    }
  }

  function remove(job: Job): void {
    const tasks = snapshot.tasks.filter((t) => t.jobId === job.id && t.parentId === null)
    const tracked = tasks.reduce(
      (sum, t) => sum + totalMs(t, snapshot.tasks, snapshot.closedMs, snapshot.entries, now),
      0
    )
    onClose()
    confirm({
      title: `Delete ${job.name}?`,
      body: `This also deletes its ${tasks.length} tasks and ${formatDuration(tracked)} of recorded time. It can't be undone.`,
      action: 'Delete job',
      danger: true,
      onConfirm: () => void attempt(() => api.deleteJob(job.id))
    })
  }

  return (
    <Dialog title={job ? 'Edit job' : 'New job'} onClose={onClose}>
      <form onSubmit={(e) => void save(e)}>
        <Field label="Name">
          <input
            autoFocus
            value={draft.name}
            onChange={(e) => setDraft({ ...draft, name: e.target.value })}
          />
        </Field>
        <fieldset className="field">
          <legend className="field-label">Color</legend>
          <span className="swatches">
            {JOB_COLORS.map((color) => (
              <input
                key={color.light}
                type="radio"
                name="color"
                aria-label={color.name}
                title={color.name}
                style={jobStyle(color.light)}
                checked={draft.color === color.light}
                onChange={() => setDraft({ ...draft, color: color.light })}
              />
            ))}
          </span>
        </fieldset>
        <fieldset className="field">
          <legend className="field-label">Workdays</legend>
          <span className="weekdays">
            {WEEKDAYS.map(([day, label]) => (
              <label key={day}>
                <input
                  type="checkbox"
                  checked={draft.weekdays.includes(day)}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      weekdays: e.target.checked
                        ? [...draft.weekdays, day]
                        : draft.weekdays.filter((d) => d !== day)
                    })
                  }
                />
                {label}
              </label>
            ))}
          </span>
        </fieldset>
        <GoalFields
          value={draft}
          weekdays={draft.weekdays}
          onChange={(goals) => setDraft({ ...draft, ...goals })}
        />
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div className="actions">
          {job && (
            <button type="button" className="danger push" onClick={() => remove(job)}>
              Delete job
            </button>
          )}
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button className="primary">{job ? 'Save' : 'Create job'}</button>
        </div>
      </form>
    </Dialog>
  )
}
