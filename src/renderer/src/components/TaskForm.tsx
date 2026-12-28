import { useState, type FormEvent } from 'react'
import type { Task } from '../../../core/types'
import type { TaskInput } from '../../../shared/api'
import { api, errorMessage } from '../api'
import { useApp } from '../context'
import { DurationField, Field, GoalFields } from './fields'
import { Icon } from './Icon'

interface TaskFormProps {
  initial: TaskInput
  /** Called with the id after saving. */
  onSaved: (id: number) => void
  onCancel?: () => void
}

export function toInput(task: Task, links: TaskInput['links']): TaskInput {
  const { completedAt: _completedAt, notes: _notes, position: _position, ...fields } = task
  return { ...fields, links }
}

/** The fields shared by the new task screen and the task details. */
export function TaskForm({ initial, onSaved, onCancel }: TaskFormProps) {
  const { snapshot } = useApp()
  const [draft, setDraft] = useState(initial)
  const [saved, setSaved] = useState(initial)
  const [error, setError] = useState<string | null>(null)
  const isNew = initial.id === null
  const isBreak = draft.type === 'break'
  const isSubtask = draft.parentId !== null
  const changed = JSON.stringify(draft) !== JSON.stringify(saved)
  const set = (fields: Partial<TaskInput>): void => setDraft({ ...draft, ...fields })
  const setLink = (index: number, fields: Partial<TaskInput['links'][number]>): void =>
    set({ links: draft.links.map((link, i) => (i === index ? { ...link, ...fields } : link)) })

  async function save(event: FormEvent): Promise<void> {
    event.preventDefault()
    setError(null)
    try {
      const id = await api.saveTask(draft)
      setSaved(draft)
      onSaved(id)
    } catch (e) {
      setError(errorMessage(e))
    }
  }

  return (
    <form onSubmit={(e) => void save(e)}>
      <Field label="Name">
        <input
          autoFocus={isNew}
          value={draft.name}
          onChange={(e) => set({ name: e.target.value })}
        />
      </Field>
      {!isBreak && !isSubtask && (
        <Field label="Job">
          <select
            value={draft.jobId ?? ''}
            onChange={(e) => set({ jobId: Number(e.target.value) })}
          >
            {snapshot.jobs.map((job) => (
              <option key={job.id} value={job.id}>
                {job.name}
              </option>
            ))}
          </select>
        </Field>
      )}
      <DurationField
        label={isBreak ? 'Duration' : 'Expected time'}
        hint={isBreak ? undefined : 'The total time to finish it.'}
        value={draft.expectedMinutes}
        onChange={(expectedMinutes) => set({ expectedMinutes })}
      />
      {!isBreak && (
        <GoalFields
          value={draft}
          weekdays={snapshot.jobs.find((j) => j.id === draft.jobId)?.weekdays ?? []}
          onChange={set}
        />
      )}
      {!isBreak && !isSubtask && (
        <label className="check">
          <input
            type="checkbox"
            checked={draft.simultaneous}
            onChange={(e) => set({ simultaneous: e.target.checked })}
          />
          <span>
            Simultaneous
            <span className="hint">Can run alongside other simultaneous tasks.</span>
          </span>
        </label>
      )}
      {!isBreak && (
        <fieldset className="field">
          <legend className="field-label">Links</legend>
          {draft.links.map((link, index) => (
            <span key={index} className="link-fields">
              <input
                aria-label="Link address"
                placeholder="https://"
                value={link.url}
                onChange={(e) => setLink(index, { url: e.target.value })}
              />
              <input
                aria-label="Link title"
                placeholder="Title"
                value={link.title}
                onChange={(e) => setLink(index, { title: e.target.value })}
              />
              <button
                type="button"
                className="icon-button"
                aria-label="Remove link"
                title="Remove link"
                onClick={() => set({ links: draft.links.filter((_, i) => i !== index) })}
              >
                <Icon name="close" />
              </button>
            </span>
          ))}
          <button
            type="button"
            className="quiet"
            onClick={() => set({ links: [...draft.links, { url: '', title: '' }] })}
          >
            <Icon name="plus" /> Add link
          </button>
        </fieldset>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {(isNew || changed) && (
        <div className="actions">
          <button type="button" onClick={() => (onCancel ? onCancel() : setDraft(saved))}>
            {isNew ? 'Cancel' : 'Discard changes'}
          </button>
          <button className="primary">
            {isNew ? (isBreak ? 'Create break' : 'Create task') : 'Save changes'}
          </button>
        </div>
      )}
    </form>
  )
}
