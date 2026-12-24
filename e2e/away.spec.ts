import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { createJob, createTask, expect, test } from './app'

const HOUR = 60 * 60_000

test('asks about a timer left running by a crash and corrects it', async ({ app }) => {
  await createJob(app.page, 'Acme')
  await createTask(app.page, 'Write docs')
  const start = app.page.getByRole('main').getByRole('button', { name: 'Start Write docs' })
  await start.click()
  await expect(start).toBeHidden()

  // As if the crash had happened three hours ago, two hours into the session.
  const page = await app.crash(() => {
    const db = new DatabaseSync(join(app.dataDir, 'my-tasks.db'))
    const now = Date.now()
    db.prepare('UPDATE time_entries SET started_at = ?').run(now - 5 * HOUR)
    db.prepare("UPDATE settings SET value = ? WHERE key = 'last_seen_at'").run(
      String(now - 3 * HOUR)
    )
    db.close()
  })
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('My Tasks stopped running at')
  await page.keyboard.press('Escape')
  await expect(dialog).toBeVisible()

  await dialog.getByRole('button', { name: /^End at \d/ }).click()
  await expect(dialog).toBeHidden()
  await page.getByRole('button', { name: 'Write docs', exact: true }).click()
  await expect(page.locator('.big-clock')).toHaveText('2:00:00')
  await expect(page.getByText('ended when the app closed')).toBeVisible()
})

test('asks after a period without activity', async ({ app: { page, electron } }) => {
  await createJob(page, 'Acme')
  await createTask(page, 'Write docs')
  await page.getByRole('main').getByRole('button', { name: 'Start Write docs' }).click()
  await page.getByRole('button', { name: /^Edit session/ }).click()
  await page.getByLabel('Start', { exact: true }).fill('2026-01-05T09:00')
  await page.getByRole('button', { name: 'Save session' }).click()
  await expect(page.getByRole('button', { name: 'Save session' })).toBeHidden()

  await electron.evaluate(({ powerMonitor }) => {
    powerMonitor.getSystemIdleTime = () => 660
  })
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('No activity since', { timeout: 7000 })
  await electron.evaluate(({ powerMonitor }) => {
    powerMonitor.getSystemIdleTime = () => 0
  })
  await dialog.getByRole('button', { name: 'Remove this time and continue now' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByText('ended when you went idle')).toBeVisible()
  await expect(page.getByRole('button', { name: /^Edit session/ })).toHaveCount(2)
})
