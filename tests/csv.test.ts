import { expect, it } from 'vitest'
import { sessionsCsv } from '../src/core/csv'
import { at, entry, job, task } from './helpers'

it('writes one row per session, with subtasks next to their task', () => {
  const tasks = [
    task(1, { name: 'Docs, "final"' }),
    task(2, { name: 'Outline', parentId: 1 }),
    task(9, { name: 'Lunch', type: 'break' })
  ]
  const entries = [
    entry(1, 1, at(21, 23), at(22, 0, 30)),
    entry(2, 9, at(22, 12), at(22, 13), { edited: true, endReason: 'manual' }),
    entry(3, 2, at(22, 14))
  ]
  const csv = sessionsCsv([job({ name: 'Acme' })], tasks, entries)
  expect(csv.startsWith('\uFEFF')).toBe(true)
  expect(csv.slice(1).split('\r\n')).toEqual([
    'job,task,subtask,type,start,end,minutes,end_reason,edited',
    'Acme,"Docs, ""final""",,work,2026-12-21 23:00:00,2026-12-22 00:30:00,90.00,paused,no',
    ',Lunch,,break,2026-12-22 12:00:00,2026-12-22 13:00:00,60.00,manual,yes',
    'Acme,"Docs, ""final""",Outline,work,2026-12-22 14:00:00,,,,no',
    ''
  ])
})
