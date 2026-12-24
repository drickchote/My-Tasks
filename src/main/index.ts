import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { app, dialog, powerMonitor } from 'electron'
import { startOfDay } from '../core/time'
import { openDatabase } from './database'
import { DesktopApi } from './desktop-api'
import { serveApi } from './ipc'
import { awayReminder, breakReminder, notify } from './reminders'
import { ToggleShortcut } from './shortcut'
import { createTray } from './tray'
import { awayWatcher } from './watch'
import { createWindow } from './window'

const CHECK_INTERVAL_MS = 5_000

function start(): void {
  mkdirSync(app.getPath('userData'), { recursive: true })
  const db = openDatabase(join(app.getPath('userData'), 'my-tasks.db'))
  let updateTray = (): void => {}
  const api = new DesktopApi(db, () => {
    api.window?.webContents.send('changed')
    updateTray()
  })
  serveApi(api, (sender) => sender === api.window?.webContents)

  function showWindow(): void {
    if (api.window === null) {
      const window = createWindow()
      // Closing only hides the window: timers go on in the tray.
      window.on('close', (event) => {
        if (quitting) return
        event.preventDefault()
        window.hide()
      })
      window.on('closed', () => (api.window = null))
      api.window = window
      return
    }
    if (api.window.isMinimized()) api.window.restore()
    api.window.show()
    api.window.focus()
  }

  /** Pauses or resumes from outside the window, and says what happened. */
  function toggle(): void {
    // Pausing now would record the unattended time without asking about it.
    if (api.awayNotice() !== null) return showWindow()
    const { action, tasks } = api.toggleTimers()
    if (api.window?.isFocused()) return
    const titles = {
      paused: 'Timer paused',
      started: 'Timer started',
      nothing: 'Nothing to resume'
    }
    notify(titles[action], tasks.join(', '), showWindow)
  }

  let quitting = false
  app.on('before-quit', () => (quitting = true))
  app.on('will-quit', () => db.close())
  app.on('second-instance', showWindow)
  app.on('activate', showWindow)
  // Keeps the app alive in the tray.
  app.on('window-all-closed', () => {})

  api.recover()
  api.heartbeat()
  const checkAway = awayWatcher(api, () => powerMonitor.getSystemIdleTime())
  const remindAway = awayReminder(api, showWindow)
  const remindBreak = breakReminder(api, showWindow)
  // The end-to-end tests run without a display, where a tray can't exist.
  if (app.commandLine.getSwitchValue('ozone-platform') !== 'headless') {
    updateTray = createTray(api, { showWindow, toggle, quit: () => app.quit() })
    updateTray()
  }

  api.shortcut = new ToggleShortcut(toggle)
  const { shortcut } = api.settings()
  if (!api.shortcut.set(shortcut)) {
    notify(
      "The global shortcut isn't available",
      `${shortcut} is in use by another app.`,
      showWindow
    )
  }

  // The data on screen depends on the current day and week.
  let today = startOfDay(Date.now())
  setInterval(() => {
    checkAway()
    remindAway()
    remindBreak()
    updateTray()
    if (startOfDay(Date.now()) === today) return
    today = startOfDay(Date.now())
    api.window?.webContents.send('changed')
  }, CHECK_INTERVAL_MS)
  // Where the system announces sleep, this makes the time exact.
  powerMonitor.on('suspend', checkAway)
  powerMonitor.on('resume', checkAway)

  showWindow()
}

// Lets tests and experiments run without touching the real data.
if (process.env.MYTASKS_DATA_DIR) app.setPath('userData', process.env.MYTASKS_DATA_DIR)

if (app.requestSingleInstanceLock()) {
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
