import type { ReactNode } from 'react'
import { goalGapMin } from '../../../core/goals'
import { formatDuration, MINUTE } from '../../../core/time'
import type { Goals, Weekday } from '../../../core/types'
import { Icon } from './Icon'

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

interface GoalFieldsProps {
  value: Goals
  weekdays: Weekday[]
  onChange: (goals: Goals) => void
}

export function GoalFields({ value, weekdays, onChange }: GoalFieldsProps) {
  // An empty goal and a goal of zero are the same.
  const goals = {
    dailyGoalMin: value.dailyGoalMin || null,
    weeklyGoalMin: value.weeklyGoalMin || null
  }
  const gap = goalGapMin(goals, weekdays)
  const difference = formatDuration(Math.abs(gap) * MINUTE)
  return (
    <>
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
      {gap !== 0 && (
        <p className="goal-note warning" role="status">
          <Icon name="warning" />
          {gap > 0
            ? `The daily goals leave ${difference} of the weekly goal uncovered.`
            : `The daily goals add up to ${difference} more than the weekly goal.`}
        </p>
      )}
    </>
  )
}
