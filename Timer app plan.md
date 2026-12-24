# Timer app plan

Name: My Tasks
Dec 24, 2026 · @Marcos Adriano Pereira dos Santos

Remote repo: git@github.com:drickchote/My-Tasks.git

A desktop app for planning how many hours to dedicate to each of 3 jobs and tracking how much time each one gets per day. Time is measured by timers on tasks and subtasks, and can be corrected when a timer is left running by mistake.

## Key decisions

- **Sessions, not counters.** Each use of the timer records a start and an end. A task’s time is the sum of its own sessions and those of its subtasks, so the task’s time advances along with the subtask’s. Editing time means correcting a timestamp.
- **Jobs sit above tasks.** The hierarchy is Job → Task → Subtask. A job holds goals and is never completed.
- **Independent daily and weekly goals.** Jobs and tasks can have either one, both or neither.

## Data model

| Table | Main fields |
| --- | --- |
| `jobs` | id, name, color, daily\_goal\_min, weekly\_goal\_min, weekdays |
| `tasks` | id, job\_id, parent\_id, type (`work` or `break`), name, expected\_minutes, daily\_goal\_min, weekly\_goal\_min, simultaneous, completed\_at, position |
| `task_links` | id, task\_id, url, title |
| `time_entries` | id, task\_id, started\_at, ended\_at (null = running), edited, end\_reason |

- A subtask is a task with a `parent_id`, limited to one level.
- A break is a task of type `break`, with no job attached.
- `expected_minutes` is the total time to complete the task, unlike goals, which repeat.
- Tasks use the `weekdays` of the job they belong to.

## Timer rules

1. **Start:** when a task starts, every other running task continues only if both are simultaneous. Otherwise, its session ends.
2. **Subtasks:** each task has at most one open session. Starting a subtask ends the session of its parent task or sibling subtask, to avoid double counting. Subtasks inherit “simultaneous” from the parent.
3. **Timed break:** ends all sessions and remembers which were active, so it can offer to resume them afterwards.
4. **Complete:** ends the session, strikes the task through and moves it to the end of the list. This can be undone. If there are open subtasks, the app asks for confirmation.
5. **Daily total:** shows both the sum per job and the actual clock time. With simultaneous tasks, 1h on the clock can add up to 2h.
6. **Midnight:** a session that runs past midnight is split only in the report, not in the database.

## Goals

| Goals set | What the app shows |
| --- | --- |
| Daily only | Today’s progress, with the weekly total for information |
| Weekly only | Suggested pace for today: time remaining at the start of the day ÷ workdays left, including today |
| Both | Today’s and this week’s progress. The daily goal never changes on its own; if you fall behind, the app shows the pace needed |

**Example:** the goal is 20h per week and 4h per day, Monday to Friday. With only 2h done on Monday, Tuesday starts with “Today: 0h of 4h”, “Week: 2h of 20h” and a notice that 4h30 per day is needed to meet the weekly goal.

- If the goals don’t match (3h per day over 5 days and 20h per week), the app warns that 5h are missing but still lets you save.
- A job’s goal is not the sum of its tasks’ goals. Time spent on a task counts towards both.
- Once the weekly goal is met, the daily suggestion drops to zero and the timer keeps counting.

## Screens

- **Main:** today’s progress per job, a task list with expandable subtasks, a start or pause button on each row and a highlight on whatever is running. Clicking a task opens its details.
- **Task details:** editing of fields, links, goals and subtasks, timer controls and a list of sessions to edit, delete or add manually.
- **New task:** job, name, expected time, goals, simultaneous and links.
- **Report:** hours per job by day and week, comparing planned and actual.

## Technology

- **Electron, React and TypeScript.** Electron provides a system tray, global shortcuts and idle detection. Tauri would produce a lighter app, but its native side is in Rust.
- **Local SQLite**, accessed only by the main process. The interface talks to it over IPC.
- **Rules in a pure TypeScript module**, independent of Electron and tested with Vitest.
- **Displayed time** calculated as `now - started_at`. `setInterval` only redraws the screen.

## Stages

| Stage | Deliverable | Done when |
| --- | --- | --- |
| 1. Engine | Database, timer rules and goal calculations | Every rule has a test |
| 2. MVP | Jobs, tasks, subtasks, start, pause, complete and edit sessions | It can be used for a full workday |
| 3. Goals and breaks | Daily and weekly progress, breaks with resume, and the report | The report shows planned and actual time per job |
| 4. Forgotten-timer protection | Idle notice, computer sleep handling and recovery of open sessions after a crash | A forgotten session can be corrected from the notice itself |
| 5. Convenience | Tray with current time, global shortcut, CSV export and installer | The app can be installed and controlled without opening the window |

It is worth using the MVP for a week before stage 3, because real use is likely to change the priorities.

## Out of scope for the first version

- Cloud sync and login
- Mobile version
- Jira or Trello integrations
