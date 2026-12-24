import type { Task } from '../../../core/types'
import { api } from '../api'
import { useApp } from '../context'
import { Icon } from './Icon'

/** Starts a task, or pauses it when it or one of its subtasks is running. */
export function TimerButton({ task, large = false }: { task: Task; large?: boolean }) {
  const { attempt } = useApp()
  const running = useIsRunning(task)
  const label = running ? 'Pause' : 'Start'
  return (
    <button
      type="button"
      className={`timer-button ${running ? 'running' : ''} ${large ? 'large' : ''}`}
      disabled={task.completedAt !== null}
      aria-label={`${label} ${task.name}`}
      title={label}
      onClick={(event) => {
        event.stopPropagation()
        void attempt(() => (running ? api.pauseTask(task.id) : api.startTask(task.id)))
      }}
    >
      <Icon name={running ? 'pause' : 'play'} />
      {large && label}
    </button>
  )
}

export function useIsRunning(task: Task): boolean {
  const { snapshot } = useApp()
  return snapshot.entries.some(
    (e) =>
      e.endedAt === null &&
      (e.taskId === task.id ||
        snapshot.tasks.some((t) => t.id === e.taskId && t.parentId === task.id))
  )
}
