import { goalProgress } from '../../../core/goals'
import type { Job } from '../../../core/types'
import { jobStyle } from '../colors'
import { useApp } from '../context'
import { GoalProgressView } from './GoalMeter'
import { Icon } from './Icon'

/** Today's progress per job. */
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
    <section className="job-card" style={jobStyle(job.color)} aria-label={job.name}>
      <header>
        <h2>
          <span className="dot" />
          {job.name}
        </h2>
        <button
          type="button"
          className="icon-button"
          aria-label={`Edit ${job.name}`}
          title="Edit job"
          onClick={onEdit}
        >
          <Icon name="edit" />
        </button>
      </header>
      <GoalProgressView progress={goalProgress(job, job.weekdays, entries, now)} />
    </section>
  )
}
