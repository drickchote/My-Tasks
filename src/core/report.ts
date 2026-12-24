import { plannedDayMs, plannedWeekMs } from './goals'
import { addDays, clockMs, sumMs, weekdayOf } from './time'
import type { Job, Task, TimeEntry } from './types'

export interface Cell {
  actualMs: number
  /** Null when the job has no goals. */
  plannedMs: number | null
}

export interface TotalCell extends Cell {
  /** Time on the clock, where simultaneous tasks count once. */
  clockMs: number
}

export interface WeekReport {
  /** Local midnight of each day, Monday to Sunday. */
  days: number[]
  jobs: { job: Job; days: Cell[]; week: Cell }[]
  totals: { days: TotalCell[]; week: TotalCell }
  /** Break time isn't part of any total. */
  breaks: { days: number[]; week: number }
}

function sumPlanned(cells: Cell[]): number | null {
  const planned = cells.flatMap((c) => (c.plannedMs === null ? [] : [c.plannedMs]))
  return planned.length === 0 ? null : planned.reduce((a, b) => a + b, 0)
}

/** Hours per job and day. Sessions that cross midnight are split here and only here. */
export function weekReport(
  jobs: Job[],
  tasks: Task[],
  entries: TimeEntry[],
  monday: number,
  now: number
): WeekReport {
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i))
  const weekEnd = addDays(monday, 7)
  const taskById = new Map(tasks.map((t) => [t.id, t]))
  const work = entries.filter((e) => taskById.get(e.taskId)?.type === 'work')
  const breaks = entries.filter((e) => taskById.get(e.taskId)?.type === 'break')

  const rows = jobs.map((job) => {
    const own = work.filter((e) => taskById.get(e.taskId)?.jobId === job.id)
    return {
      job,
      days: days.map((day) => ({
        actualMs: sumMs(own, day, addDays(day, 1), now),
        plannedMs: plannedDayMs(job, job.weekdays, weekdayOf(day))
      })),
      week: {
        actualMs: sumMs(own, monday, weekEnd, now),
        plannedMs: plannedWeekMs(job, job.weekdays)
      }
    }
  })

  const total = (cells: Cell[], from: number, to: number): TotalCell => ({
    actualMs: sumMs(work, from, to, now),
    clockMs: clockMs(work, from, to, now),
    plannedMs: sumPlanned(cells)
  })

  return {
    days,
    jobs: rows,
    totals: {
      days: days.map((day, i) =>
        total(
          rows.map((r) => r.days[i]),
          day,
          addDays(day, 1)
        )
      ),
      week: total(
        rows.map((r) => r.week),
        monday,
        weekEnd
      )
    },
    breaks: {
      days: days.map((day) => sumMs(breaks, day, addDays(day, 1), now)),
      week: sumMs(breaks, monday, weekEnd, now)
    }
  }
}
