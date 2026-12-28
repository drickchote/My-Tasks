import { useState, type FormEvent } from 'react'
import { splitLinks } from '../../../core/links'
import type { Task } from '../../../core/types'
import { api } from '../api'
import { useApp } from '../context'

/** Free text about a task. Web addresses in it can be clicked. */
export function Notes({ task }: { task: Task }) {
  const { attempt } = useApp()
  /** Null when not editing. */
  const [draft, setDraft] = useState<string | null>(null)

  function save(event: FormEvent): void {
    event.preventDefault()
    if (draft === null) return
    void attempt(() => api.saveNotes(task.id, draft)).then((ok) => ok && setDraft(null))
  }

  return (
    <section className="panel-section">
      <header>
        <h3>Notes</h3>
        {draft === null && (
          <button
            type="button"
            className="quiet"
            aria-label={task.notes === '' ? 'Add notes' : 'Edit notes'}
            onClick={() => setDraft(task.notes)}
          >
            {task.notes === '' ? 'Add' : 'Edit'}
          </button>
        )}
      </header>
      {draft !== null ? (
        <form onSubmit={save}>
          <textarea
            autoFocus
            aria-label="Notes"
            placeholder="Anything worth keeping, including links"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
          <div className="actions">
            <button type="button" onClick={() => setDraft(null)}>
              Cancel
            </button>
            <button className="primary">Save notes</button>
          </div>
        </form>
      ) : (
        task.notes !== '' && (
          <p className="notes">
            {splitLinks(task.notes).map(({ text, url }, index) =>
              url === undefined ? (
                text
              ) : (
                <a key={index} href={url} target="_blank" rel="noreferrer">
                  {text}
                </a>
              )
            )}
          </p>
        )
      )}
    </section>
  )
}
