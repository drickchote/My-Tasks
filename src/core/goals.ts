import { addDays, MINUTE, startOfDay, startOfWeek, sumMs, weekdayOf } from './time'
import type { Goals, TimeEntry, Weekday } from './types'

export interface GoalProgress {
  todayMs: number
  weekMs: number
  dailyGoalMs: number | null
  weeklyGoalMs: number | null
  isWorkday: boolean
  /** Workdays from today to Sunday, today included. */
  workdaysLeft: number
  /** Weekly goal without a daily one: how much to do today to stay on pace. */
  suggestedTodayMs: number | null
  /** Both goals set and behind: the time per remaining workday that would meet the weekly goal. */
  paceNeededMs: number | null
  /** What is missing from the weekly goal when there are no workdays left to do it. */
  shortfallMs: number | null
  weeklyGoalMet: boolean
}

/** `entries` are the ones that count towards the goals; those outside this week are ignored. */
export function goalProgress(
  goals: Goals,
  weekdays: Weekday[],
  entries: TimeEntry[],
  now: number
): GoalProgress {
  const today = startOfDay(now)
  const tomorrow = addDays(today, 1)
  const monday = startOfWeek(now)

  const todayMs = sumMs(entries, today, tomorrow, now)
  const beforeTodayMs = sumMs(entries, monday, today, now)
  const weekMs = beforeTodayMs + todayMs
  const dailyGoalMs = goals.dailyGoalMin === null ? null : goals.dailyGoalMin * MINUTE
  const weeklyGoalMs = goals.weeklyGoalMin === null ? null : goals.weeklyGoalMin * MINUTE
  const isWorkday = weekdays.includes(weekdayOf(now))
  const workdaysLeft = weekdays.filter((d) => d >= weekdayOf(now)).length
  const weeklyGoalMet = weeklyGoalMs !== null && weekMs >= weeklyGoalMs

  let suggestedTodayMs: number | null = null
  let paceNeededMs: number | null = null
  let shortfallMs: number | null = null
  if (weeklyGoalMs !== null) {
    // Measured from the start of the day, so the target doesn't move while working towards it.
    const paceMs = workdaysLeft === 0 ? 0 : (weeklyGoalMs - beforeTodayMs) / workdaysLeft
    if (dailyGoalMs === null) {
      suggestedTodayMs = weeklyGoalMet || !isWorkday ? 0 : paceMs
    } else if (!weeklyGoalMet && Math.floor(paceMs / MINUTE) > goals.dailyGoalMin!) {
      paceNeededMs = paceMs
    }
    if (!weeklyGoalMet && workdaysLeft === 0) shortfallMs = weeklyGoalMs - weekMs
  }

  return {
    todayMs,
    weekMs,
    dailyGoalMs,
    weeklyGoalMs,
    isWorkday,
    workdaysLeft,
    suggestedTodayMs,
    paceNeededMs,
    shortfallMs,
    weeklyGoalMet
  }
}

/**
 * Minutes the daily goals leave uncovered in the weekly one. Negative when they add up to more, zero
 * when they match or when there is nothing to compare.
 */
export function goalGapMin(goals: Goals, weekdays: Weekday[]): number {
  if (goals.dailyGoalMin === null || goals.weeklyGoalMin === null) return 0
  return goals.weeklyGoalMin - goals.dailyGoalMin * weekdays.length
}

/** Planned time for one day. A weekly goal alone is spread evenly over the workdays. */
export function plannedDayMs(goals: Goals, weekdays: Weekday[], day: Weekday): number | null {
  if (goals.dailyGoalMin === null && goals.weeklyGoalMin === null) return null
  if (!weekdays.includes(day)) return 0
  return (goals.dailyGoalMin ?? goals.weeklyGoalMin! / weekdays.length) * MINUTE
}

export function plannedWeekMs(goals: Goals, weekdays: Weekday[]): number | null {
  if (goals.weeklyGoalMin !== null) return goals.weeklyGoalMin * MINUTE
  if (goals.dailyGoalMin !== null) return goals.dailyGoalMin * weekdays.length * MINUTE
  return null
}
