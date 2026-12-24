import { RuleError, type Goals, type Weekday } from '../core/types'
import type { JobInput, LinkInput, TaskInput } from '../shared/api'

function name(value: string, what: string): string {
  const trimmed = value.trim()
  if (trimmed === '') throw new RuleError(`Give the ${what} a name.`)
  return trimmed
}

/** Zero means the same as leaving the field empty. */
function minutes(value: number | null, limit: number, message: string): number | null {
  if (value === null || value === 0) return null
  if (!Number.isInteger(value) || value < 0 || value > limit) throw new RuleError(message)
  return value
}

function goals(input: Goals): Goals {
  return {
    dailyGoalMin: minutes(input.dailyGoalMin, 24 * 60, 'A daily goal goes up to 24 hours.'),
    weeklyGoalMin: minutes(input.weeklyGoalMin, 7 * 24 * 60, 'A weekly goal goes up to 168 hours.')
  }
}

export function webUrl(value: string): string {
  const trimmed = value.trim()
  const candidate = /^[a-z][a-z\d+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`
  const url = URL.canParse(candidate) ? new URL(candidate) : null
  if (url === null || !['http:', 'https:'].includes(url.protocol)) {
    throw new RuleError(`"${trimmed}" isn't a web address.`)
  }
  return url.href
}

export function validJob(input: JobInput): JobInput {
  const weekdays = ([1, 2, 3, 4, 5, 6, 7] as Weekday[]).filter((d) => input.weekdays.includes(d))
  if (weekdays.length === 0) throw new RuleError('Choose at least one workday.')
  if (!/^#[\da-f]{6}$/i.test(input.color)) throw new RuleError('Choose a color for the job.')
  return {
    id: input.id,
    name: name(input.name, 'job'),
    color: input.color,
    weekdays,
    ...goals(input)
  }
}

export function validTask(input: TaskInput): TaskInput {
  const links = input.links
    .filter((link) => link.url.trim() !== '')
    .map((link): LinkInput => ({ url: webUrl(link.url), title: link.title.trim() }))
  const common = {
    ...input,
    name: name(input.name, input.type === 'break' ? 'break' : 'task'),
    expectedMinutes: minutes(input.expectedMinutes, 600_000, "The expected time isn't valid."),
    links
  }
  if (input.type !== 'break') return { ...common, ...goals(input) }
  return {
    ...common,
    jobId: null,
    parentId: null,
    dailyGoalMin: null,
    weeklyGoalMin: null,
    simultaneous: false
  }
}
