import { useState, type FormEvent } from 'react'
import { api, errorMessage } from '../api'
import { useApp } from '../context'
import { Dialog } from './Dialog'
import { Field } from './fields'

export function SettingsDialog({ onClose }: { onClose: () => void }) {
  const { snapshot } = useApp()
  const [draft, setDraft] = useState(snapshot.settings)
  const [error, setError] = useState<string | null>(null)

  async function save(event: FormEvent): Promise<void> {
    event.preventDefault()
    try {
      await api.saveSettings(draft)
      onClose()
    } catch (e) {
      setError(errorMessage(e))
    }
  }

  return (
    <Dialog title="Settings" onClose={onClose}>
      <form onSubmit={(e) => void save(e)}>
        <Field
          label="Ask about running timers after"
          hint="Minutes without using the mouse or keyboard. Use 0 to never ask."
        >
          <input
            type="number"
            min="0"
            value={draft.idleMinutes}
            onChange={(e) => setDraft({ ...draft, idleMinutes: Number(e.target.value) })}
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
          <button className="primary">Save</button>
        </div>
      </form>
    </Dialog>
  )
}
