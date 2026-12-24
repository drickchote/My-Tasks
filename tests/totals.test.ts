import { expect, it } from 'vitest'
import { todayMs, totalMs } from '../src/core/totals'
import { at, entry, HOUR, task } from './helpers'

const tasks = [task(1), task(2, { parentId: 1 }), task(3)]

it('advances the time of a task along with its running subtask', () => {
  const closed = { 1: HOUR, 2: 2 * HOUR, 3: 9 * HOUR }
  const entries = [entry(10, 2, at(22, 9))]
  expect(totalMs(tasks[0], tasks, closed, entries, at(22, 10))).toBe(4 * HOUR)
  expect(totalMs(tasks[1], tasks, closed, entries, at(22, 10))).toBe(3 * HOUR)
  expect(totalMs(tasks[2], tasks, closed, entries, at(22, 10))).toBe(9 * HOUR)
})

it("counts only today's part of a session that began yesterday", () => {
  expect(todayMs([entry(10, 1, at(21, 22), at(22, 1))], at(22, 9))).toBe(HOUR)
})
