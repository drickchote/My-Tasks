import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { app, BrowserWindow, dialog, powerMonitor } from 'electron'
import { startOfDay } from '../core/time'
import { openDatabase } from './database'
import { serveApi } from './ipc'
import { awayReminder, breakReminder } from './reminders'
import { Service } from './service'
import { awayWatcher } from './watch'
import { createWindow } from './window'

let window: BrowserWindow | null = null

function showWindow(): void {
  if (window === null) {
    window = createWindow()
    window.on('closed', () => (window = null))
  }
  if (window.isMinimized()) window.restore()
  window.show()
  window.focus()
}

function notifyWindow(): void {
  window?.webContents.send('changed')
}

function start(): void {
  mkdirSync(app.getPath('userData'), { recursive: true })
  const db = openDatabase(join(app.getPath('userData'), 'my-tasks.db'))
  const service = new Service(db, notifyWindow)
  serveApi(service, (sender) => sender === window?.webContents)
  app.on('will-quit', () => db.close())

  service.recover()
  service.heartbeat()
  const checkAway = awayWatcher(service, () => powerMonitor.getSystemIdleTime())
  const remindAway = awayReminder(service, showWindow)
  const remindBreak = breakReminder(service, showWindow)

  // The data on screen depends on the current day and week.
  let today = startOfDay(Date.now())
  setInterval(() => {
    checkAway()
    remindAway()
    remindBreak()
    if (startOfDay(Date.now()) === today) return
    today = startOfDay(Date.now())
    notifyWindow()
  }, 5_000)
  // Where the system announces sleep, this makes the time exact.
  powerMonitor.on('suspend', checkAway)
  powerMonitor.on('resume', checkAway)

  showWindow()
}

// Lets tests and experiments run without touching the real data.
if (process.env.MYTASKS_DATA_DIR) app.setPath('userData', process.env.MYTASKS_DATA_DIR)

if (app.requestSingleInstanceLock()) {
  app.on('second-instance', showWindow)
  app.on('window-all-closed', () => app.quit())
  app
    .whenReady()
    .then(start)
    .catch((error: unknown) => {
      console.error(error)
      dialog.showErrorBox(
        "My Tasks can't start",
        error instanceof Error ? error.message : String(error)
      )
      app.exit(1)
    })
} else {
  app.quit()
}
