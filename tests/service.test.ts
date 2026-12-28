import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeEach, describe, expect, it } from 'vitest'
import { openDatabase } from '../src/main/database'
import { Service } from '../src/main/service'
import type { JobInput, TaskInput } from '../src/shared/api'
import { at, HOUR, MIN } from './helpers'

let now: number
let service: Service
let changes: number
let jobId: number

const jobInput = (fields: Partial<JobInput> = {}): JobInput => ({
  id: null,
  name: 'Acme',
  color: '#336699',
  dailyGoalMin: null,
  weeklyGoalMin: null,
  weekdays: [1, 2, 3, 4, 5],
  ...fields
})
const taskInput = (fields: Partial<TaskInput> = {}): TaskInput => ({
  id: null,
  type: 'work',
  jobId,
  parentId: null,
  name: 'Write docs',
  expectedMinutes: null,
  dailyGoalMin: null,
  weeklyGoalMin: null,
  simultaneous: false,
  links: [],
  ...fields
})
const add = (fields: Partial<TaskInput> = {}): number => service.saveTask(taskInput(fields))
const breakId = (): number => service.getSnapshot().tasks.find((t) => t.type === 'break')!.id
const running = (): number[] =>
  service
    .getSnapshot()
    .entries.filter((e) => e.endedAt === null)
    .map((e) => e.taskId)

beforeEach(() => {
  now = at(22, 9)
  changes = 0
  service = new Service(
    openDatabase(':memory:'),
    () => changes++,
    () => now
  )
  jobId = service.saveJob(jobInput())
})

describe('timers', () => {
  it('records the start and end of each session', () => {
    const a = add()
    const b = add()
    service.startTask(a)
    now += HOUR
    service.startTask(b)
    now += 30 * MIN
    service.pauseTask(b)
    expect(service.listEntries(a)).toMatchObject([
      { startedAt: at(22, 9), endedAt: at(22, 10), endReason: 'switched', edited: false }
    ])
    expect(service.getSnapshot().closedMs).toEqual({ [a]: HOUR, [b]: 30 * MIN })
    expect(running()).toEqual([])
  })

  it('keeps simultaneous tasks running together', () => {
    const a = add({ simultaneous: true })
    const b = add({ simultaneous: true })
    service.startTask(a)
    service.startTask(b)
    expect(running()).toEqual([a, b])
  })

  it('drops sessions with no duration', () => {
    const a = add()
    service.startTask(a)
    service.pauseTask(a)
    expect(service.listEntries(a)).toEqual([])
  })

  it('ends the session, asks about open subtasks, and can undo', () => {
    const parent = add()
    const sub = add({ parentId: parent, name: 'Outline' })
    service.startTask(sub)
    now += HOUR
    expect(service.completeTask(parent)).toEqual({
      status: 'needs-confirmation',
      openSubtasks: ['Outline']
    })
    expect(running()).toEqual([sub])
    expect(service.completeTask(parent, true)).toEqual({ status: 'done' })
    expect(running()).toEqual([])
    service.undoCompletion(parent)
    expect(service.getSnapshot().tasks.filter((t) => t.completedAt !== null)).toEqual([])
  })
})

describe('breaks', () => {
  it('resumes everything that was running', () => {
    const a = add({ simultaneous: true })
    const b = add({ simultaneous: true })
    service.startTask(a)
    service.startTask(b)
    now += HOUR
    service.startTask(breakId())
    expect(running()).toEqual([breakId()])
    now += 10 * MIN
    expect(service.getSnapshot().resumable).toEqual([a, b])
    service.resumeAfterBreak()
    expect(running()).toEqual([a, b])
    expect(service.getSnapshot().resumable).toEqual([])
  })

  it('stops offering when dismissed, until the next break', () => {
    const a = add()
    const breakAfterWork = (): void => {
      service.startTask(a)
      now += HOUR
      service.startTask(breakId())
      now += 10 * MIN
      service.pauseTask(breakId())
    }
    breakAfterWork()
    service.dismissResume()
    expect(service.getSnapshot().resumable).toEqual([])
    now += MIN
    breakAfterWork()
    expect(service.getSnapshot().resumable).toEqual([a])
  })
})

describe('controls outside the window', () => {
  it('pauses what is running and resumes it', () => {
    const a = add({ simultaneous: true, name: 'A' })
    const b = add({ simultaneous: true, name: 'B' })
    service.startTask(a)
    service.startTask(b)
    now += HOUR
    expect(service.toggleTimers()).toEqual({ action: 'paused', tasks: ['A', 'B'] })
    expect(running()).toEqual([])
    now += HOUR
    expect(service.toggleTimers()).toEqual({ action: 'started', tasks: ['A', 'B'] })
    expect(running()).toEqual([a, b])
  })

  it('goes back to work during a break', () => {
    const a = add({ name: 'A' })
    service.startTask(a)
    now += HOUR
    service.startTask(breakId())
    now += MIN
    expect(service.toggleTimers()).toEqual({ action: 'started', tasks: ['A'] })
    expect(running()).toEqual([a])
  })

  it('does not resume what was completed', () => {
    service.startTask(add())
    now += HOUR
    const [task] = running()
    service.completeTask(task)
    expect(service.toggleTimers()).toEqual({ action: 'nothing', tasks: [] })
  })

  it('describes the timers for the tray', () => {
    const a = add({ name: 'A' })
    const sub = add({ name: 'Sub', parentId: a })
    const idle = add({ name: 'Never timed' })
    service.startTask(a)
    now += HOUR
    service.startTask(sub)
    now += 5 * MIN
    const state = service.trayState()
    expect(state.running).toEqual(['Sub · 5min'])
    expect(state.recent).toEqual([{ id: a, name: 'A' }])
    expect(state.recent).not.toContainEqual({ id: idle, name: 'Never timed' })
    expect(state.breaks.map((t) => t.name)).toEqual(['Short break', 'Lunch'])
  })
})

describe('correcting sessions', () => {
  it('moves the end of a forgotten timer', () => {
    const a = add()
    service.startTask(a)
    now += 5 * HOUR
    const [open] = service.listEntries(a)
    service.saveEntry({ ...open, endedAt: at(22, 10) })
    expect(service.listEntries(a)).toMatchObject([
      { endedAt: at(22, 10), edited: true, endReason: 'manual' }
    ])
  })

  it('corrects the start of a running session without stopping it', () => {
    const a = add()
    service.startTask(a)
    const [open] = service.listEntries(a)
    service.saveEntry({ ...open, startedAt: at(22, 8) })
    expect(service.listEntries(a)).toMatchObject([{ startedAt: at(22, 8), endedAt: null }])
  })

  it('adds and deletes sessions', () => {
    const a = add()
    const id = service.saveEntry({ id: null, taskId: a, startedAt: at(21, 9), endedAt: at(21, 11) })
    expect(service.getSnapshot().closedMs[a]).toBe(2 * HOUR)
    service.deleteEntry(id)
    expect(service.listEntries(a)).toEqual([])
  })

  it('rejects impossible sessions and overlaps within the same task', () => {
    const a = add()
    const sub = add({ parentId: a })
    const other = add()
    const save = (taskId: number, startedAt: number, endedAt: number | null): number =>
      service.saveEntry({ id: null, taskId, startedAt, endedAt })
    save(a, at(21, 9), at(21, 11))
    expect(() => save(a, at(21, 12), at(21, 12))).toThrow('after the start')
    expect(() => save(a, at(22, 8), at(22, 10))).toThrow('future')
    expect(() => save(a, at(22, 8), null)).toThrow('end of the session')
    expect(() => save(sub, at(21, 10), at(21, 12))).toThrow('overlaps')
    expect(() => save(sub, at(21, 11), at(21, 12))).not.toThrow()
    expect(() => save(other, at(21, 10), at(21, 12))).not.toThrow()
  })
})

describe('jobs and tasks', () => {
  it('moves subtasks to the new job along with their parent', () => {
    const other = service.saveJob(jobInput({ name: 'Other' }))
    const parent = add()
    const sub = add({ parentId: parent })
    service.saveTask(taskInput({ id: parent, jobId: other }))
    expect(service.getSnapshot().tasks.find((t) => t.id === sub)?.jobId).toBe(other)
  })

  it('limits subtasks to one level', () => {
    const sub = add({ parentId: add() })
    expect(() => add({ parentId: sub })).toThrow("Subtasks can't have subtasks")
  })

  it('reorders among siblings only', () => {
    const a = add()
    const sub = add({ parentId: a })
    const b = add()
    service.moveTask(b, 'up')
    service.moveTask(b, 'up')
    service.moveTask(sub, 'up')
    const order = service.getSnapshot().tasks.filter((t) => t.jobId === jobId && !t.parentId)
    expect(order.map((t) => t.id)).toEqual([b, a])
  })

  it('normalizes links and refuses unsafe ones', () => {
    add({
      links: [
        { url: 'example.com/a', title: ' Spec ' },
        { url: '  ', title: '' }
      ]
    })
    expect(service.getSnapshot().links).toMatchObject([
      { url: 'https://example.com/a', title: 'Spec' }
    ])
    expect(() => add({ links: [{ url: 'file:///etc/passwd', title: '' }] })).toThrow('web address')
    expect(() => add({ links: [{ url: 'javascript:alert(1)', title: '' }] })).toThrow('web address')
  })

  it('keeps notes when the task is edited or completed', () => {
    const a = add()
    const notes = (): string => service.getSnapshot().tasks.find((t) => t.id === a)!.notes
    expect(notes()).toBe('')
    service.saveNotes(a, '  First line\nhttps://example.com/1\n')
    service.saveTask(taskInput({ id: a, name: 'Renamed' }))
    service.completeTask(a)
    expect(notes()).toBe('First line\nhttps://example.com/1')
    service.saveNotes(a, 'Added afterwards')
    expect(notes()).toBe('Added afterwards')
    service.saveNotes(a, ' ')
    expect(notes()).toBe('')
    expect(() => service.saveNotes(99, 'x')).toThrow()
  })

  it('validates names, goals and weekdays', () => {
    expect(() => service.saveJob(jobInput({ name: ' ' }))).toThrow('name')
    expect(() => service.saveJob(jobInput({ weekdays: [] }))).toThrow('workday')
    expect(() => service.saveJob(jobInput({ dailyGoalMin: 25 * 60 }))).toThrow('24 hours')
    expect(() => add({ jobId: 99 })).toThrow('Choose a job')
  })

  it('deletes a job with its tasks and sessions', () => {
    service.startTask(add())
    now += HOUR
    service.deleteJob(jobId)
    const { jobs, tasks, entries } = service.getSnapshot()
    expect([jobs, tasks.filter((t) => t.type === 'work'), entries]).toEqual([[], [], []])
  })
})

describe('storage', () => {
  it('changes nothing and reports nothing when a change fails', () => {
    const a = add()
    changes = 0
    expect(() => service.saveTask(taskInput({ id: a, name: '' }))).toThrow()
    expect(changes).toBe(0)
    expect(service.getSnapshot().tasks.find((t) => t.id === a)?.name).toBe('Write docs')
  })

  it('adds notes to a database from before they existed', () => {
    const dir = mkdtempSync(join(tmpdir(), 'mytasks-'))
    try {
      const old = openDatabase(join(dir, 'test.db'))
      new Service(old).saveJob(jobInput({ name: 'Kept' }))
      old.exec('ALTER TABLE tasks DROP COLUMN notes; PRAGMA user_version = 1')
      old.close()
      const upgraded = openDatabase(join(dir, 'test.db'))
      const { jobs, tasks } = new Service(upgraded).getSnapshot()
      upgraded.close()
      expect(jobs.map((j) => j.name)).toEqual(['Kept'])
      expect(tasks.map((t) => t.notes)).toEqual(['', ''])
    } finally {
      rmSync(dir, { recursive: true })
    }
  })

  it('keeps data between runs', () => {
    const dir = mkdtempSync(join(tmpdir(), 'mytasks-'))
    try {
      const first = openDatabase(join(dir, 'test.db'))
      new Service(first).saveJob(jobInput({ name: 'Kept' }))
      first.close()
      const second = openDatabase(join(dir, 'test.db'))
      const { jobs, tasks } = new Service(second).getSnapshot()
      second.close()
      expect(jobs.map((j) => j.name)).toEqual(['Kept'])
      expect(tasks).toHaveLength(2)
    } finally {
      rmSync(dir, { recursive: true })
    }
  })
})
