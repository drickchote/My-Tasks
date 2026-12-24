import { describe, expect, it } from 'vitest'
import { weekReport } from '../src/core/report'
import { clockMs, formatClock, formatDuration, startOfWeek, sumMs } from '../src/core/time'
import { at, entry, HOUR, job, MIN, task } from './helpers'

describe('rule 5: daily total', () => {
  it('counts simultaneous tasks twice in the sum and once on the clock', () => {
    const entries = [entry(1, 1, at(21, 9), at(21, 10)), entry(2, 2, at(21, 9), at(21, 10))]
    expect(sumMs(entries, at(21), at(22), at(21, 12))).toBe(2 * HOUR)
    expect(clockMs(entries, at(21), at(22), at(21, 12))).toBe(HOUR)
  })

  it('merges partial overlaps, nested sessions and gaps', () => {
    const entries = [
      entry(1, 1, at(21, 9), at(21, 11)),
      entry(2, 2, at(21, 10), at(21, 12)),
      entry(3, 3, at(21, 10), at(21, 10, 30)),
      entry(4, 1, at(21, 14))
    ]
    expect(clockMs(entries, at(21), at(22), at(21, 15))).toBe(4 * HOUR)
  })
})

describe('rule 6: midnight', () => {
  const entries = [entry(1, 1, at(21, 23), at(22, 1, 30))]
  const report = weekReport([job()], [task(1)], entries, at(21), at(23))

  it('splits a session between both days', () => {
    expect(report.jobs[0].days.map((d) => d.actualMs)).toEqual([HOUR, 90 * MIN, 0, 0, 0, 0, 0])
  })

  it('leaves the session itself untouched', () => {
    expect(entries).toEqual([entry(1, 1, at(21, 23), at(22, 1, 30))])
  })

  it('splits between weeks', () => {
    const sunday = [entry(1, 1, at(20, 23), at(21, 2))]
    expect(weekReport([job()], [task(1)], sunday, at(21), at(23)).jobs[0].week.actualMs).toBe(
      2 * HOUR
    )
    expect(weekReport([job()], [task(1)], sunday, at(14), at(23)).jobs[0].week.actualMs).toBe(HOUR)
  })
})

describe('weekly report', () => {
  const jobs = [
    job({ id: 1, dailyGoalMin: 120 }),
    job({ id: 2, weeklyGoalMin: 600 }),
    job({ id: 3 })
  ]
  const tasks = [
    task(1),
    task(2, { parentId: 1 }),
    task(3, { jobId: 2, simultaneous: true }),
    task(9, { type: 'break' })
  ]
  const entries = [
    entry(1, 1, at(21, 9), at(21, 10)),
    entry(2, 2, at(21, 10), at(21, 11)),
    entry(3, 3, at(21, 10), at(21, 11)),
    entry(4, 9, at(21, 11), at(21, 12)),
    entry(5, 1, at(22, 9))
  ]
  const report = weekReport(jobs, tasks, entries, at(21), at(22, 9, 30))

  it('compares planned and actual time per job', () => {
    expect(report.jobs[0].days[0]).toEqual({ actualMs: 2 * HOUR, plannedMs: 2 * HOUR })
    expect(report.jobs[0].week).toEqual({ actualMs: 2.5 * HOUR, plannedMs: 10 * HOUR })
    expect(report.jobs[1].week).toEqual({ actualMs: HOUR, plannedMs: 10 * HOUR })
    expect(report.jobs[2].week).toEqual({ actualMs: 0, plannedMs: null })
  })

  it('totals the sum and the clock, without breaks', () => {
    expect(report.totals.days[0]).toEqual({
      actualMs: 3 * HOUR,
      clockMs: 2 * HOUR,
      plannedMs: 4 * HOUR
    })
    expect(report.breaks.week).toBe(HOUR)
  })
})

describe('time helpers', () => {
  it('starts weeks on Monday', () => {
    expect(startOfWeek(at(21))).toBe(at(21))
    expect(startOfWeek(at(27, 23, 59))).toBe(at(21))
  })

  it('formats durations', () => {
    expect([0, 45 * MIN, 5 * HOUR, 4.5 * HOUR, HOUR + 5 * MIN].map(formatDuration)).toEqual([
      '0h',
      '45min',
      '5h',
      '4h30',
      '1h05'
    ])
    expect(formatClock(HOUR + 4 * MIN + 9_999)).toBe('1:04:09')
  })
})
