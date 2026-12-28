# My Tasks

A desktop app for planning how many hours to give each of your jobs and tracking how much time each
one gets. Timers run on tasks and subtasks, and every session can be corrected afterwards.

- **Timers:** starting a task stops the others, unless both are marked as simultaneous.
- **Goals:** daily and weekly, per job or task, with the pace needed when you fall behind.
- **Notes and links:** keep text and web addresses with each task, even after completing it.
- **Breaks:** stop everything and offer to resume it afterwards.
- **Report:** planned and actual hours per job, by day and week, with CSV export.
- **Forgotten timers:** the app asks what to do with the time when you go idle, the computer sleeps
  or the app closes with a timer running.
- **Tray and global shortcut:** pause and resume without opening the window (`Ctrl+Alt+P`, which you
  can change in the settings).

Data stays on your computer, in `~/.config/My Tasks/my-tasks.db` (SQLite).

## Install (Ubuntu and Debian)

```sh
npm install
npm run dist
sudo apt install ./dist/my-tasks_*_amd64.deb
```

Closing the window keeps the app in the tray. To exit, use **Quit** in the tray menu.

On GNOME with Wayland, the system asks you to approve the global shortcut the first time. It only
works in the installed app, because GNOME identifies the app by its `.desktop` file.

## Development

Requires Node.js 22.12 or later.

| Command             | What it does                                             |
| ------------------- | -------------------------------------------------------- |
| `npm run dev`       | Runs the app and reloads the interface as you edit       |
| `npm test`          | Unit tests: rules, goals, reports, database              |
| `npm run test:e2e`  | Builds the app and tests it without opening a window     |
| `npm run typecheck` | Checks the types                                         |
| `npm run format`    | Formats the code                                         |
| `npm run dist`      | Builds the `.deb` in `dist/`                             |

If Electron stops with "The SUID sandbox helper binary was found, but is not configured correctly",
Ubuntu is restricting the sandbox of apps that aren't installed. For development, run it without
one: `ELECTRON_DISABLE_SANDBOX=1 npm run dev`.

`npm run dev` uses the same data as the installed app. To keep them apart, set a different folder:
`MYTASKS_DATA_DIR=/tmp/my-tasks npm run dev`.

### Structure

| Folder         | Contents                                                                  |
| -------------- | ------------------------------------------------------------------------- |
| `src/core`     | The rules, in pure TypeScript: timers, goals, reports, absences, CSV      |
| `src/main`     | Electron's main process: database, service, tray, shortcut, notifications |
| `src/preload`  | The bridge between the interface and the main process                     |
| `src/shared`   | The API that both sides agree on                                          |
| `src/renderer` | The interface, in React                                                   |
| `tests`, `e2e` | Unit and end-to-end tests                                                 |

SQLite comes from Node's built-in `node:sqlite`, so there are no native modules to compile. To
change the database schema, add an item to `MIGRATIONS` in `src/main/database.ts`.

See [Timer app plan.md](Timer%20app%20plan.md) for the decisions behind the rules.
