import { Notification } from 'electron'
import { formatDuration, MINUTE } from '../core/time'
import type { Service } from './service'

export function notify(title: string, body: string, onClick: () => void): void {
  if (!Notification.isSupported()) return
  const notification = new Notification({ title, body })
  notification.on('click', onClick)
  notification.show()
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
