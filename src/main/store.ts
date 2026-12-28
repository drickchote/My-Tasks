import type { DatabaseSync } from 'node:sqlite'
import type { Transition } from '../core/timer'
import type { EndReason, Job, Task, TaskLink, TaskType, TimeEntry, Weekday } from '../core/types'
import type { LinkInput } from '../shared/api'

type Row = Record<string, unknown>

const toJob = (r: Row): Job => ({
  id: r.id as number,
  name: r.name as string,
  color: r.color as string,
  dailyGoalMin: r.daily_goal_min as number | null,
  weeklyGoalMin: r.weekly_goal_min as number | null,
  weekdays: [...(r.weekdays as string)].map((d) => Number(d) as Weekday)
})

const toTask = (r: Row): Task => ({
  id: r.id as number,
  jobId: r.job_id as number | null,
  parentId: r.parent_id as number | null,
  type: r.type as TaskType,
  name: r.name as string,
  expectedMinutes: r.expected_minutes as number | null,
  dailyGoalMin: r.daily_goal_min as number | null,
  weeklyGoalMin: r.weekly_goal_min as number | null,
  simultaneous: r.simultaneous === 1,
  completedAt: r.completed_at as number | null,
  notes: r.notes as string,
  position: r.position as number
})

const toEntry = (r: Row): TimeEntry => ({
  id: r.id as number,
  taskId: r.task_id as number,
  startedAt: r.started_at as number,
  endedAt: r.ended_at as number | null,
  edited: r.edited === 1,
  endReason: r.end_reason as EndReason | null
})

/** Reads and writes rows. The rules live in the core module and in the service. */
export class Store {
  constructor(private readonly db: DatabaseSync) {}

  jobs(): Job[] {
    return this.db.prepare('SELECT * FROM jobs ORDER BY id').all().map(toJob)
  }

  saveJob(job: Omit<Job, 'id'> & { id: number | null }): number {
    const values = [job.name, job.color, job.dailyGoalMin, job.weeklyGoalMin, job.weekdays.join('')]
    if (job.id === null) {
      const sql = `INSERT INTO jobs (name, color, daily_goal_min, weekly_goal_min, weekdays)
        VALUES (?, ?, ?, ?, ?)`
      return Number(this.db.prepare(sql).run(...values).lastInsertRowid)
    }
    const sql = `UPDATE jobs SET name = ?, color = ?, daily_goal_min = ?, weekly_goal_min = ?,
      weekdays = ? WHERE id = ?`
    this.db.prepare(sql).run(...values, job.id)
    return job.id
  }

  deleteJob(id: number): void {
    this.db.prepare('DELETE FROM jobs WHERE id = ?').run(id)
  }

  tasks(): Task[] {
    return this.db.prepare('SELECT * FROM tasks ORDER BY position, id').all().map(toTask)
  }

  insertTask(task: Omit<Task, 'id' | 'position' | 'completedAt' | 'notes'>): number {
    const sql = `INSERT INTO tasks (job_id, parent_id, type, name, expected_minutes, daily_goal_min,
        weekly_goal_min, simultaneous, position)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, (SELECT COALESCE(MAX(position), 0) + 1 FROM tasks))`
    const result = this.db
      .prepare(sql)
      .run(
        task.jobId,
        task.parentId,
        task.type,
        task.name,
        task.expectedMinutes,
        task.dailyGoalMin,
        task.weeklyGoalMin,
        Number(task.simultaneous)
      )
    return Number(result.lastInsertRowid)
  }

  updateTask(task: Task): void {
    const sql = `UPDATE tasks SET job_id = ?, name = ?, expected_minutes = ?, daily_goal_min = ?,
      weekly_goal_min = ?, simultaneous = ? WHERE id = ?`
    this.db
      .prepare(sql)
      .run(
        task.jobId,
        task.name,
        task.expectedMinutes,
        task.dailyGoalMin,
        task.weeklyGoalMin,
        Number(task.simultaneous),
        task.id
      )
    this.db.prepare('UPDATE tasks SET job_id = ? WHERE parent_id = ?').run(task.jobId, task.id)
  }

  setNotes(id: number, notes: string): void {
    this.db.prepare('UPDATE tasks SET notes = ? WHERE id = ?').run(notes, id)
  }

  setCompleted(ids: number[], completedAt: number | null): void {
    const statement = this.db.prepare('UPDATE tasks SET completed_at = ? WHERE id = ?')
    for (const id of ids) statement.run(completedAt, id)
  }

  swapPositions(a: Task, b: Task): void {
    const statement = this.db.prepare('UPDATE tasks SET position = ? WHERE id = ?')
    statement.run(b.position, a.id)
    statement.run(a.position, b.id)
  }

  deleteTask(id: number): void {
    this.db.prepare('DELETE FROM tasks WHERE id = ?').run(id)
  }

  links(): TaskLink[] {
    return this.db
      .prepare('SELECT id, task_id AS taskId, url, title FROM task_links ORDER BY id')
      .all()
      .map((r) => ({ ...r }) as unknown as TaskLink)
  }

  replaceLinks(taskId: number, links: LinkInput[]): void {
    this.db.prepare('DELETE FROM task_links WHERE task_id = ?').run(taskId)
    const insert = this.db.prepare('INSERT INTO task_links (task_id, url, title) VALUES (?, ?, ?)')
    for (const link of links) insert.run(taskId, link.url, link.title)
  }

  openEntries(): TimeEntry[] {
    return this.db
      .prepare('SELECT * FROM time_entries WHERE ended_at IS NULL ORDER BY started_at, id')
      .all()
      .map(toEntry)
  }

  /** Entries that touch [from, to). Running ones are open-ended. */
  entriesBetween(from: number, to: number): TimeEntry[] {
    return this.db
      .prepare(
        `SELECT * FROM time_entries WHERE started_at < ? AND (ended_at IS NULL OR ended_at > ?)
         ORDER BY started_at, id`
      )
      .all(to, from)
      .map(toEntry)
  }

  /** Entries of a task and its subtasks, latest first. */
  familyEntries(taskId: number): TimeEntry[] {
    return this.db
      .prepare(
        `SELECT e.* FROM time_entries e JOIN tasks t ON t.id = e.task_id
         WHERE t.id = ? OR t.parent_id = ? ORDER BY e.started_at DESC, e.id DESC`
      )
      .all(taskId, taskId)
      .map(toEntry)
  }

  /** Tasks that have been timed, the latest one first. */
  recentTaskIds(): number[] {
    return this.db
      .prepare('SELECT task_id FROM time_entries GROUP BY task_id ORDER BY MAX(started_at) DESC')
      .all()
      .map((r) => r.task_id as number)
  }

  entry(id: number): TimeEntry | undefined {
    const row = this.db.prepare('SELECT * FROM time_entries WHERE id = ?').get(id)
    return row && toEntry(row)
  }

  closedMs(): Record<number, number> {
    const rows = this.db
      .prepare(
        `SELECT task_id, SUM(ended_at - started_at) AS ms FROM time_entries
         WHERE ended_at IS NOT NULL GROUP BY task_id`
      )
      .all()
    return Object.fromEntries(rows.map((r) => [r.task_id, r.ms]))
  }

  insertEntry(entry: Omit<TimeEntry, 'id'>): number {
    const sql = `INSERT INTO time_entries (task_id, started_at, ended_at, edited, end_reason)
      VALUES (?, ?, ?, ?, ?)`
    const { taskId, startedAt, endedAt, edited, endReason } = entry
    const result = this.db.prepare(sql).run(taskId, startedAt, endedAt, Number(edited), endReason)
    return Number(result.lastInsertRowid)
  }

  updateEntry(entry: TimeEntry): void {
    const sql = `UPDATE time_entries SET started_at = ?, ended_at = ?, edited = ?, end_reason = ?
      WHERE id = ?`
    const { id, startedAt, endedAt, edited, endReason } = entry
    this.db.prepare(sql).run(startedAt, endedAt, Number(edited), endReason, id)
  }

  deleteEntry(id: number): void {
    this.db.prepare('DELETE FROM time_entries WHERE id = ?').run(id)
  }

  /** Sessions that would end up with no duration are removed. */
  applyTransition({ end, start }: Transition): void {
    const remove = this.db.prepare('DELETE FROM time_entries WHERE id = ? AND started_at >= ?')
    const close = this.db.prepare(
      'UPDATE time_entries SET ended_at = ?, end_reason = ?, edited = MAX(edited, ?) WHERE id = ?'
    )
    for (const { entryId, endedAt, reason } of end) {
      if (remove.run(entryId, endedAt).changes === 0)
        close.run(endedAt, reason, Number(reason === 'manual'), entryId)
    }
    for (const { taskId, startedAt } of start) {
      this.insertEntry({ taskId, startedAt, endedAt: null, edited: false, endReason: null })
    }
  }

  setting(key: string): string | null {
    const row = this.db.prepare('SELECT value FROM settings WHERE key = ?').get(key)
    return row ? (row.value as string) : null
  }

  setSetting(key: string, value: string): void {
    this.db
      .prepare(
        'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value'
      )
      .run(key, value)
  }
}
