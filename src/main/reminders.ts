import { Notification } from 'electron'
import { formatDuration, MINUTE } from '../core/time'
import type { Service } from './service'

export function notify(title: string, body: string, onClick: () => void): void {
  if (!Notification.isSupported()) return
  const notification = new Notification({ title, body })
  notification.on('click', onClick)
  notification.show()
}

/** Returns a check that notifies once about each absence with timers running. */
export function awayReminder(service: Service, onClick: () => void): () => void {
  let reminded: number | null = null
  return () => {
    const away = service.awayNotice()
    if (away === null || away.since === reminded) return
    reminded = away.since
    // After a crash the window opens with the question, so a notification would only repeat it.
    if (away.kind === 'crash') return
    notify(
      away.kind === 'idle' ? 'Are you still working?' : 'The computer was asleep',
      'A timer kept running. Choose what to do with the time.',
      onClick
    )
  }
}

/** Returns a check that notifies once when the break in progress runs out of time. */
export function breakReminder(service: Service, onClick: () => void): () => void {
  let reminded: number | null = null
  return () => {
    const current = service.currentBreak()
    if (current === null || current.entry.id === reminded) return
    const { task, entry } = current
    if (task.expectedMinutes === null) return
    if (Date.now() < entry.startedAt + task.expectedMinutes * MINUTE) return
    reminded = entry.id
    const duration = formatDuration(task.expectedMinutes * MINUTE)
    notify(`${task.name} is over`, `Your ${duration} are up. Open My Tasks to resume.`, onClick)
  }
}
