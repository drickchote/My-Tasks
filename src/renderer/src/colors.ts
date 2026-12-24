import type { CSSProperties } from 'react'

/** Each color has a step for dark surfaces. The light one is what gets saved. */
export const JOB_COLORS = [
  { name: 'Blue', light: '#257de0', dark: '#338ced' },
  { name: 'Orange', light: '#f47230', dark: '#e76624' },
  { name: 'Aqua', light: '#00b894', dark: '#00a888' },
  { name: 'Yellow', light: '#f2a600', dark: '#d28e05' },
  { name: 'Magenta', light: '#ee7fac', dark: '#e24d8b' },
  { name: 'Green', light: '#008a17', dark: '#0aac23' },
  { name: 'Violet', light: '#6a4ce2', dark: '#9887ef' },
  { name: 'Red', light: '#ec4647', dark: '#eb6263' }
]

/** Makes `var(--job)` available to an element and everything inside it. */
export function jobStyle(color: string | undefined): CSSProperties {
  if (color === undefined) return {}
  const dark = JOB_COLORS.find((c) => c.light === color)?.dark ?? color
  return { '--job-light': color, '--job-dark': dark } as CSSProperties
}
