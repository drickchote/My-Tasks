import { useEffect, useState } from 'react'
import { weekReport, type Cell } from '../../../core/report'
import { addDays, formatDuration, startOfDay, startOfWeek } from '../../../core/time'
import type { TimeEntry } from '../../../core/types'
import { api } from '../api'
import { jobStyle } from '../colors'
import { useApp } from '../context'
import { Meter } from './GoalMeter'
import { Icon } from './Icon'

const weekdayName = new Intl.DateTimeFormat(undefined, { weekday: 'short' })
const shortDate = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' })
const longDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' })

/** Planned and actual hours per job, by day and week. */
export function Report() {
  const { snapshot, now, attempt } = useApp()
  const thisWeek = startOfWeek(now)
  const [monday, setMonday] = useState(thisWeek)
  const [entries, setEntries] = useState<TimeEntry[] | null>(null)

  useEffect(() => {
    let current = true
    void attempt(async () => {
      const result = await api.entriesBetween(monday, addDays(monday, 7))
      if (current) setEntries(result)
    })
    return () => {
      current = false
    }
    // A new snapshot means that something changed.
  }, [monday, snapshot, attempt])

  if (entries === null) return null
  const report = weekReport(snapshot.jobs, snapshot.tasks, entries, monday, now)
  const { totals } = report
  const today = startOfDay(now)
  return (
    <section className="report" aria-label="Weekly report">
      <header className="report-header">
        <h2>{longDate.formatRange(monday, addDays(monday, 6))}</h2>
        <button
          type="button"
          className="icon-button"
          aria-label="Previous week"
          title="Previous week"
          onClick={() => setMonday(addDays(monday, -7))}
        >
          <Icon name="left" />
        </button>
        <button
          type="button"
          className="icon-button"
          aria-label="Next week"
          title="Next week"
          disabled={monday >= thisWeek}
          onClick={() => setMonday(addDays(monday, 7))}
        >
          <Icon name="chevron" />
        </button>
        {monday !== thisWeek && (
          <button type="button" onClick={() => setMonday(thisWeek)}>
            This week
          </button>
        )}
        <button
          type="button"
          className="push"
          onClick={() => void attempt(() => api.exportCsv(monday, addDays(monday, 7)))}
        >
          Export week
        </button>
        <button type="button" onClick={() => void attempt(() => api.exportCsv(null, null))}>
          Export all
        </button>
      </header>
      <div className="report-scroll">
        <table>
          <thead>
            <tr>
              <th scope="col">Job</th>
              {report.days.map((day) => (
                <th key={day} scope="col" aria-current={day === today ? 'date' : undefined}>
                  {weekdayName.format(day)}
                  <span className="secondary block">{shortDate.format(day)}</span>
                </th>
              ))}
              <th scope="col">Week</th>
            </tr>
          </thead>
          <tbody>
            {report.jobs.map(({ job, days, week }) => (
              <tr key={job.id} style={jobStyle(job.color)}>
                <th scope="row">
                  <span className="job-name">
                    <span className="dot" />
                    {job.name}
                  </span>
                </th>
                {days.map((cell, i) => (
                  <ReportCell key={report.days[i]} cell={cell} isFuture={report.days[i] > today} />
                ))}
                <ReportCell cell={week} />
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">All jobs</th>
              {[...totals.days, totals.week].map((cell, i) => (
                <td key={i}>
                  <strong>{formatDuration(cell.actualMs)}</strong>
                  {cell.plannedMs !== null && cell.plannedMs > 0 && (
                    <span className="secondary block">of {formatDuration(cell.plannedMs)}</span>
                  )}
                </td>
              ))}
            </tr>
            <tr>
              <th scope="row">On the clock</th>
              {[...totals.days, totals.week].map((cell, i) => (
                <td key={i}>{formatDuration(cell.clockMs)}</td>
              ))}
            </tr>
            <tr>
              <th scope="row">Breaks</th>
              {[...report.breaks.days, report.breaks.week].map((ms, i) => (
                <td key={i}>{formatDuration(ms)}</td>
              ))}
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="secondary">
        Planned time comes from the goals each job has now. Simultaneous tasks count in full for
        each job, and once on the clock.
      </p>
    </section>
  )
}

function ReportCell({ cell, isFuture = false }: { cell: Cell; isFuture?: boolean }) {
  const { actualMs, plannedMs } = cell
  const hasPlan = plannedMs !== null && plannedMs > 0
  if (actualMs === 0 && (isFuture || !hasPlan)) {
    return <td className="secondary">{hasPlan ? `${formatDuration(plannedMs)} planned` : '–'}</td>
  }
  return (
    <td>
      <strong>{formatDuration(actualMs)}</strong>
      {hasPlan && (
        <>
          <span className="secondary block">of {formatDuration(plannedMs)}</span>
          <Meter label="Planned time done" actualMs={actualMs} targetMs={plannedMs} />
        </>
      )}
    </td>
  )
}
