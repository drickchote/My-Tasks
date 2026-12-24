import { formatDuration } from '../../../core/time'
import { todayMs } from '../../../core/totals'
import type { Job } from '../../../core/types'
import { jobStyle } from '../colors'
import { useApp } from '../context'

/** Today's time per job. */
export function JobCards({ onEdit }: { onEdit: (job: Job) => void }) {
  const { snapshot } = useApp()
  return (
    <div className="job-cards">
      {snapshot.jobs.map((job) => (
        <JobCard key={job.id} job={job} onEdit={() => onEdit(job)} />
      ))}
    </div>
  )
}

function JobCard({ job, onEdit }: { job: Job; onEdit: () => void }) {
  const { snapshot, now } = useApp()
  const ids = new Set(snapshot.tasks.filter((t) => t.jobId === job.id).map((t) => t.id))
  const entries = snapshot.entries.filter((e) => ids.has(e.taskId))
  return (
    <button type="button" className="job-card" style={jobStyle(job.color)} onClick={onEdit}>
      <span className="job-name">
        <span className="dot" />
        {job.name}
      </span>
      <strong className="job-today">{formatDuration(todayMs(entries, now))}</strong>
    </button>
  )
}
