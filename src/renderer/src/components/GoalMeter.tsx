import { formatDuration } from '../../../core/time'
import type { GoalProgress } from '../../../core/goals'
import { Icon } from './Icon'

interface MeterProps {
  label: string
  actualMs: number
  targetMs: number
}

export function Meter({ label, actualMs, targetMs }: MeterProps) {
  const percent = targetMs === 0 ? 100 : Math.min(100, (actualMs / targetMs) * 100)
  return (
    <span
      className="meter"
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(percent)}
      aria-valuetext={`${formatDuration(actualMs)} of ${formatDuration(targetMs)}`}
    >
      <span style={{ width: `${percent}%` }} />
    </span>
  )
}

/** Today and this week against the goals of a job or a task. */
export function GoalProgressView({ progress: p }: { progress: GoalProgress }) {
  const target = p.dailyGoalMs ?? p.suggestedTodayMs
  return (
    <span className="goal-progress">
      <span>
        <strong className="job-today">{formatDuration(p.todayMs)}</strong>
        <span className="secondary">
          {p.dailyGoalMs !== null
            ? ` of ${formatDuration(p.dailyGoalMs)} today`
            : p.suggestedTodayMs
              ? ` of ${formatDuration(p.suggestedTodayMs)} suggested today`
              : ' today'}
        </span>
      </span>
      {target !== null && target > 0 && (
        <Meter label="Today" actualMs={p.todayMs} targetMs={target} />
      )}
      <span className="secondary">
        Week: {formatDuration(p.weekMs)}
        {p.weeklyGoalMs !== null && ` of ${formatDuration(p.weeklyGoalMs)}`}
      </span>
      {p.weeklyGoalMs !== null && (
        <Meter label="This week" actualMs={p.weekMs} targetMs={p.weeklyGoalMs} />
      )}
      {p.weeklyGoalMet && (
        <span className="goal-note">
          <Icon name="check" /> Weekly goal met
        </span>
      )}
      {p.paceNeededMs !== null && (
        <span className="goal-note warning">
          <Icon name="warning" /> {formatDuration(p.paceNeededMs)} per day needed to meet the weekly
          goal
        </span>
      )}
      {p.shortfallMs !== null && (
        <span className="goal-note warning">
          <Icon name="warning" /> {formatDuration(p.shortfallMs)} short, with no workdays left this
          week
        </span>
      )}
    </span>
  )
}
