import { describe, expect, it } from 'vitest'
import { goalGapMin, goalProgress, plannedDayMs, plannedWeekMs } from '../src/core/goals'
import type { Goals, Weekday } from '../src/core/types'
import { at, entry, HOUR, MIN } from './helpers'

const WEEKDAYS: Weekday[] = [1, 2, 3, 4, 5]
const goals = (daily: number | null, weekly: number | null): Goals => ({
  dailyGoalMin: daily === null ? null : daily * 60,
  weeklyGoalMin: weekly === null ? null : weekly * 60
})
/** `hours` of work starting at 8:00. */
const worked = (day: number, hours: number) => entry(day, 1, at(day, 8), at(day, 8) + hours * HOUR)

describe('daily goal only', () => {
  it("shows today's progress and the week for information", () => {
    const p = goalProgress(goals(4, null), WEEKDAYS, [worked(21, 3), worked(22, 1)], at(22, 12))
    expect(p).toMatchObject({
      todayMs: HOUR,
      weekMs: 4 * HOUR,
      dailyGoalMs: 4 * HOUR,
      weeklyGoalMs: null,
      suggestedTodayMs: null,
      paceNeededMs: null
    })
  })

  it('ignores last week', () => {
    const p = goalProgress(goals(4, null), WEEKDAYS, [worked(20, 5)], at(21, 12))
    expect(p.weekMs).toBe(0)
  })
})

describe('weekly goal only', () => {
  it('divides what was left at the start of the day by the workdays left', () => {
    const p = goalProgress(goals(null, 20), WEEKDAYS, [worked(21, 2)], at(22, 7))
    expect(p.workdaysLeft).toBe(4)
    expect(p.suggestedTodayMs).toBe(4.5 * HOUR)
  })

  it("does not move the suggestion because of today's work", () => {
    const p = goalProgress(goals(null, 20), WEEKDAYS, [worked(21, 2), worked(22, 3)], at(22, 12))
    expect(p.suggestedTodayMs).toBe(4.5 * HOUR)
  })

  it('drops to zero once the weekly goal is met, and keeps counting', () => {
    const p = goalProgress(goals(null, 4), WEEKDAYS, [worked(21, 3), worked(22, 2)], at(22, 12))
    expect(p).toMatchObject({ suggestedTodayMs: 0, weeklyGoalMet: true, weekMs: 5 * HOUR })
  })

  it('suggests nothing on a day off', () => {
    const p = goalProgress(goals(null, 10), [2, 4], [], at(21, 9))
    expect(p).toMatchObject({ isWorkday: false, workdaysLeft: 2, suggestedTodayMs: 0 })
  })

  it('reports what is missing when no workdays are left', () => {
    const p = goalProgress(goals(null, 10), WEEKDAYS, [worked(21, 7)], at(26, 9))
    expect(p).toMatchObject({ workdaysLeft: 0, suggestedTodayMs: 0, shortfallMs: 3 * HOUR })
  })
})

describe('both goals', () => {
  it("matches the plan's example", () => {
    const p = goalProgress(goals(4, 20), WEEKDAYS, [worked(21, 2)], at(22, 7))
    expect(p).toMatchObject({
      todayMs: 0,
      dailyGoalMs: 4 * HOUR,
      weekMs: 2 * HOUR,
      weeklyGoalMs: 20 * HOUR,
      paceNeededMs: 4.5 * HOUR
    })
  })

  it('needs no extra pace when on track', () => {
    const p = goalProgress(goals(4, 20), WEEKDAYS, [worked(21, 4)], at(22, 7))
    expect(p.paceNeededMs).toBeNull()
  })

  it('needs no extra pace once the weekly goal is met', () => {
    const p = goalProgress(goals(1, 10), WEEKDAYS, [worked(21, 10)], at(22, 7))
    expect(p.paceNeededMs).toBeNull()
  })
})

describe('goals that do not match', () => {
  it('finds the 5 hours missing in the plan example', () => {
    expect(goalGapMin(goals(3, 20), WEEKDAYS)).toBe(5 * 60)
  })

  it('is negative when the daily goals add up to more', () => {
    expect(goalGapMin(goals(5, 20), WEEKDAYS)).toBe(-5 * 60)
  })

  it('is zero when they match or when one is not set', () => {
    expect(goalGapMin(goals(4, 20), WEEKDAYS)).toBe(0)
    expect(goalGapMin(goals(4, null), WEEKDAYS)).toBe(0)
  })
})

describe('planned time', () => {
  it('uses the daily goal on workdays only', () => {
    expect(plannedDayMs(goals(3, 20), WEEKDAYS, 1)).toBe(3 * HOUR)
    expect(plannedDayMs(goals(3, 20), WEEKDAYS, 6)).toBe(0)
  })

  it('spreads a weekly goal over the workdays', () => {
    expect(plannedDayMs(goals(null, 8), WEEKDAYS, 2)).toBe(96 * MIN)
  })

  it('derives the week from the daily goal when there is no weekly one', () => {
    expect(plannedWeekMs(goals(3, null), WEEKDAYS)).toBe(15 * HOUR)
    expect(plannedWeekMs(goals(3, 20), WEEKDAYS)).toBe(20 * HOUR)
    expect(plannedWeekMs(goals(null, null), WEEKDAYS)).toBeNull()
  })
})
