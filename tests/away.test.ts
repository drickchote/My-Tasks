import { beforeEach, describe, expect, it } from 'vitest'
import { openDatabase } from '../src/main/database'
import { Service } from '../src/main/service'
import { awayWatcher } from '../src/main/watch'
import { at, HOUR, MIN } from './helpers'

let now: number
let db: ReturnType<typeof openDatabase>
let service: Service
let a: number
let b: number

const addTask = (jobId: number, name: string): number =>
  service.saveTask({
    id: null,
    type: 'work',
    jobId,
    parentId: null,
    name,
    expectedMinutes: null,
    dailyGoalMin: null,
    weeklyGoalMin: null,
    simultaneous: true,
    links: []
  })
const start = (): Service => new Service(db, undefined, () => now)
const running = (): number[] =>
  service
    .getSnapshot()
    .entries.filter((e) => e.endedAt === null)
    .map((e) => e.taskId)

beforeEach(() => {
  now = at(22, 9)
  db = openDatabase(':memory:')
  service = start()
  const jobId = service.saveJob({
    id: null,
    name: 'Acme',
    color: '#336699',
    dailyGoalMin: null,
    weeklyGoalMin: null,
    weekdays: [1]
  })
  a = addTask(jobId, 'A')
  b = addTask(jobId, 'B')
})

describe('noticing', () => {
  let idle: number
  let check: () => void
  const wait = (ms: number): void => {
    for (const end = now + ms; now < end;) {
      now += 5000
      check()
    }
  }
  beforeEach(() => {
    idle = 0
    check = awayWatcher(
      service,
      () => idle,
      () => now
    )
    service.startTask(a)
  })

  it('asks after the idle limit, counting from the last activity', () => {
    wait(HOUR)
    expect(service.awayNotice()).toBeNull()
    idle = 600
    check()
    expect(service.awayNotice()).toEqual({
      kind: 'idle',
      since: at(22, 9, 50),
      sessions: [{ taskId: a, startedAt: at(22, 9) }]
    })
  })

  it('respects the limit in the settings, and zero turns it off', () => {
    idle = 700
    now += MIN
    service.startTask(b)
    service.saveSettings({ idleMinutes: 0, shortcut: '' })
    wait(20 * MIN)
    expect(service.awayNotice()).toBeNull()
  })

  it('takes a gap between checks as sleep', () => {
    wait(30 * MIN)
    now += 3 * HOUR
    check()
    expect(service.awayNotice()).toMatchObject({ kind: 'sleep', since: at(22, 9, 30) })
  })

  it('keeps the first notice when the computer sleeps while idle', () => {
    wait(30 * MIN)
    idle = 600
    check()
    now += 3 * HOUR
    check()
    expect(service.awayNotice()).toMatchObject({ kind: 'idle', since: at(22, 9, 20) })
  })

  it('ignores breaks and moments without timers', () => {
    const lunch = service.getSnapshot().tasks.find((t) => t.name === 'Lunch')!.id
    now += MIN
    service.startTask(lunch)
    wait(5 * MIN)
    now += HOUR
    check()
    expect(service.awayNotice()).toBeNull()
    service.pauseTask(lunch)
    now += HOUR
    check()
    expect(service.awayNotice()).toBeNull()
  })

  it('forgets the notice when the timers are paused some other way', () => {
    now += HOUR
    check()
    service.pauseTask(a)
    expect(service.getSnapshot().away).toBeNull()
  })
})

describe('recovering after a crash', () => {
  it('asks about sessions left open, from the last time the app was seen', () => {
    service.startTask(a)
    now += HOUR
    service.heartbeat()
    now += 5 * HOUR
    service = start()
    service.recover()
    expect(service.awayNotice()).toMatchObject({ kind: 'crash', since: at(22, 10) })
    service.resolveAway({ action: 'discard', resume: false })
    expect(service.listEntries(a)).toMatchObject([{ endedAt: at(22, 10), endReason: 'crash' }])
  })

  it('covers a timer started right before the crash', () => {
    service.startTask(a)
    now += HOUR
    service = start()
    service.recover()
    expect(service.awayNotice()).not.toBeNull()
    service.resolveAway({ action: 'discard', resume: false })
    expect(service.listEntries(a)).toEqual([])
  })

  it('asks again when the app closed without an answer', () => {
    service.startTask(a)
    now += HOUR
    service.reportAway('idle', at(22, 9, 45))
    service.heartbeat()
    service = start()
    service.recover()
    expect(service.awayNotice()).toMatchObject({ since: at(22, 9, 45) })
  })

  it('says nothing after a quick restart', () => {
    service.startTask(a)
    now += MIN
    service = start()
    service.recover()
    expect(service.awayNotice()).toBeNull()
    expect(running()).toEqual([a])
  })
})

describe('answering', () => {
  beforeEach(() => {
    service.startTask(a)
    now += 10 * MIN
    service.startTask(b)
    now += 2 * HOUR
    service.reportAway('idle', at(22, 10))
  })

  it('keeps the time', () => {
    service.resolveAway({ action: 'keep' })
    expect(running()).toEqual([a, b])
    expect(service.awayNotice()).toBeNull()
  })

  it('ends the sessions when the user left and starts them again now', () => {
    service.resolveAway({ action: 'discard', resume: true })
    expect(running()).toEqual([a, b])
    expect(service.getSnapshot().closedMs).toEqual({ [a]: HOUR, [b]: 50 * MIN })
    expect(service.listEntries(a)[1]).toMatchObject({ endReason: 'idle', edited: false })
  })

  it('ends the sessions at a chosen time', () => {
    service.resolveAway({ action: 'end-at', at: at(22, 9, 30) })
    expect(running()).toEqual([])
    expect(service.listEntries(b)).toMatchObject([
      { endedAt: at(22, 9, 30), endReason: 'manual', edited: true }
    ])
  })

  it('refuses a time before a session began and keeps asking', () => {
    expect(() => service.resolveAway({ action: 'end-at', at: at(22, 9, 5) })).toThrow(
      'after the start'
    )
    expect(() => service.resolveAway({ action: 'end-at', at: NaN })).toThrow('Fill in')
    expect(service.awayNotice()).not.toBeNull()
  })
})
