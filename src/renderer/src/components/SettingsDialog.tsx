import { useState, type FormEvent, type KeyboardEvent } from 'react'
import { api, errorMessage } from '../api'
import { useApp } from '../context'
import { Dialog } from './Dialog'
import { Field } from './fields'

/** The pressed keys in Electron's format, or null while they aren't a usable shortcut. */
function toAccelerator(event: KeyboardEvent): string | null {
  const key = /^(?:Key|Digit)([A-Z\d])$|^(F\d{1,2})$/.exec(event.code)
  if (key === null) return null
  const modifiers = [
    event.ctrlKey && 'CommandOrControl',
    event.altKey && 'Alt',
    event.shiftKey && 'Shift',
    event.metaKey && 'Super'
  ].filter((m) => m !== false)
  // On its own or with Shift, a letter would stop working everywhere else.
  if (key[1] && modifiers.every((m) => m === 'Shift')) return null
  return [...modifiers, key[1] ?? key[2]].join('+')
}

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
        <Field
          label="Shortcut to pause and resume from any app"
          hint="Click the field and press the keys. Backspace removes the shortcut."
        >
          <input
            readOnly
            placeholder="None"
            value={draft.shortcut.replace('CommandOrControl', 'Ctrl')}
            onKeyDown={(event) => {
              if (event.key === 'Backspace') return setDraft({ ...draft, shortcut: '' })
              const shortcut = toAccelerator(event)
              if (shortcut === null) return
              event.preventDefault()
              setDraft({ ...draft, shortcut })
            }}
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
