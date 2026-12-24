import { MINUTE } from './time'
import type { Job, Task, TimeEntry } from './types'

const HEADER = ['job', 'task', 'subtask', 'type', 'start', 'end', 'minutes', 'end_reason', 'edited']

function cell(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value
}

/** Local time in the format that spreadsheets recognize as a date. */
function dateTime(at: number): string {
  const date = new Date(at)
  const pad = (n: number): string => String(n).padStart(2, '0')
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ` +
    `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
  )
}

/** One row per session, as recorded. The end and the minutes of running sessions are empty. */
export function sessionsCsv(jobs: Job[], tasks: Task[], entries: TimeEntry[]): string {
  const jobById = new Map(jobs.map((j) => [j.id, j]))
  const taskById = new Map(tasks.map((t) => [t.id, t]))
  const rows = entries.flatMap((e) => {
    const task = taskById.get(e.taskId)
    if (task === undefined) return []
    const parent = task.parentId === null ? undefined : taskById.get(task.parentId)
    return [
      [
        jobById.get(task.jobId ?? 0)?.name ?? '',
        (parent ?? task).name,
        parent ? task.name : '',
        task.type,
        dateTime(e.startedAt),
        e.endedAt === null ? '' : dateTime(e.endedAt),
        e.endedAt === null ? '' : ((e.endedAt - e.startedAt) / MINUTE).toFixed(2),
        e.endReason ?? '',
        e.edited ? 'yes' : 'no'
      ]
    ]
  })
  // The byte order mark makes Excel read the file as UTF-8.
  return '\uFEFF' + [HEADER, ...rows].map((row) => row.map(cell).join(',') + '\r\n').join('')
}
