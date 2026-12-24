import { startOfDay } from '../../core/time'

const time = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' })
const day = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short' })

export const formatTime = (at: number): string => time.format(at)
export const formatDayTime = (at: number): string => `${day.format(at)}, ${time.format(at)}`

/** The time alone when it falls on the same day as `reference`. */
export function formatNear(at: number, reference: number): string {
  return startOfDay(at) === startOfDay(reference) ? formatTime(at) : formatDayTime(at)
}

/** A timestamp in the format of `<input type="datetime-local">`. */
export function toInput(at: number): string {
  const date = new Date(at)
  const pad = (n: number): string => String(n).padStart(2, '0')
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
  )
}

/** Keeps the original timestamp, milliseconds included, unless the user changed the field. */
export function fromInput(value: string, original: number | null): number | null {
  if (value === '') return null
  return original !== null && toInput(original) === value ? original : new Date(value).getTime()
}
