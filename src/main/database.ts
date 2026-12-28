import { DatabaseSync } from 'node:sqlite'

/** Each item upgrades the database by one version. Never change one that has been released. */
const MIGRATIONS = [
  `
  CREATE TABLE jobs (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    color TEXT NOT NULL,
    daily_goal_min INTEGER,
    weekly_goal_min INTEGER,
    weekdays TEXT NOT NULL -- ISO weekday digits: '12345' is Monday to Friday
  ) STRICT;

  CREATE TABLE tasks (
    id INTEGER PRIMARY KEY,
    job_id INTEGER REFERENCES jobs(id) ON DELETE CASCADE,
    parent_id INTEGER REFERENCES tasks(id) ON DELETE CASCADE,
    type TEXT NOT NULL CHECK (type IN ('work', 'break')),
    name TEXT NOT NULL,
    expected_minutes INTEGER,
    daily_goal_min INTEGER,
    weekly_goal_min INTEGER,
    simultaneous INTEGER NOT NULL DEFAULT 0,
    completed_at INTEGER,
    position INTEGER NOT NULL,
    CHECK ((type = 'break') = (job_id IS NULL))
  ) STRICT;
  CREATE INDEX tasks_by_job ON tasks(job_id);
  CREATE INDEX tasks_by_parent ON tasks(parent_id);

  CREATE TABLE task_links (
    id INTEGER PRIMARY KEY,
    task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    url TEXT NOT NULL,
    title TEXT NOT NULL
  ) STRICT;
  CREATE INDEX task_links_by_task ON task_links(task_id);

  CREATE TABLE time_entries (
    id INTEGER PRIMARY KEY,
    task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    started_at INTEGER NOT NULL, -- milliseconds since the Unix epoch
    ended_at INTEGER, -- null while running
    edited INTEGER NOT NULL DEFAULT 0,
    end_reason TEXT,
    CHECK (ended_at IS NULL OR ended_at > started_at)
  ) STRICT;
  CREATE INDEX time_entries_by_task ON time_entries(task_id);
  CREATE INDEX time_entries_by_end ON time_entries(ended_at);
  CREATE UNIQUE INDEX one_open_session_per_task ON time_entries(task_id) WHERE ended_at IS NULL;

  CREATE TABLE settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  ) STRICT;

  INSERT INTO tasks (type, name, expected_minutes, position)
  VALUES ('break', 'Short break', 10, 1), ('break', 'Lunch', 60, 2);
  `,
  `ALTER TABLE tasks ADD COLUMN notes TEXT NOT NULL DEFAULT ''`
]

export function openDatabase(path: string): DatabaseSync {
  const db = new DatabaseSync(path)
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;')
  const { user_version: version } = db.prepare('PRAGMA user_version').get() as {
    user_version: number
  }
  if (version > MIGRATIONS.length) {
    db.close()
    throw new Error('The database was created by a newer version of My Tasks.')
  }
  for (let i = version; i < MIGRATIONS.length; i++) {
    transaction(db, () => {
      db.exec(MIGRATIONS[i])
      db.exec(`PRAGMA user_version = ${i + 1}`)
    })
  }
  return db
}

export function transaction<T>(db: DatabaseSync, run: () => T): T {
  db.exec('BEGIN IMMEDIATE')
  try {
    const result = run()
    db.exec('COMMIT')
    return result
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}
