import type { ReactNode } from 'react'
import type { Goals } from '../../../core/types'

interface FieldProps {
  label: string
  hint?: string
  children: ReactNode
}

export function Field({ label, hint, children }: FieldProps) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="hint">{hint}</span>}
    </label>
  )
}

interface DurationFieldProps {
  label: string
  hint?: string
  /** In minutes. Null when empty. */
  value: number | null
  onChange: (value: number | null) => void
}

export function DurationField({ label, hint, value, onChange }: DurationFieldProps) {
  const hours = value === null ? '' : Math.floor(value / 60)
  const minutes = value === null ? '' : value % 60
  const update = (h: string, m: string): void =>
    onChange(h === '' && m === '' ? null : Math.max(0, Math.round(Number(h) * 60 + Number(m))))
  return (
    <fieldset className="field">
      <legend className="field-label">{label}</legend>
      <span className="duration">
        <input
          type="number"
          min="0"
          aria-label={`${label}, hours`}
          value={hours}
          onChange={(e) => update(e.target.value, String(minutes))}
        />
        h
        <input
          type="number"
          min="0"
          aria-label={`${label}, minutes`}
          value={minutes}
          onChange={(e) => update(String(hours), e.target.value)}
        />
        min
      </span>
      {hint && <span className="hint">{hint}</span>}
    </fieldset>
  )
}

export function GoalFields({ value, onChange }: { value: Goals; onChange: (goals: Goals) => void }) {
  return (
    <div className="field-row">
      <DurationField
        label="Daily goal"
        value={value.dailyGoalMin}
        onChange={(dailyGoalMin) => onChange({ ...value, dailyGoalMin })}
      />
      <DurationField
        label="Weekly goal"
        value={value.weeklyGoalMin}
        onChange={(weeklyGoalMin) => onChange({ ...value, weeklyGoalMin })}
      />
    </div>
  )
}
