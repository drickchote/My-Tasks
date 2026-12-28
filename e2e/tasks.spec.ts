import { createJob, createTask, expect, test } from './app'

test('tracks a task from creation to completion', async ({ app: { page } }) => {
  await createJob(page, 'Acme')
  await createTask(page, 'Write docs')
  await createTask(page, 'Fix bugs')
  const list = page.getByRole('main')

  await list.getByRole('button', { name: 'Start Write docs' }).click()
  await expect(list.getByRole('button', { name: 'Pause Write docs' })).toBeVisible()
  await expect(list.locator('.clock')).toHaveText('0:00:02')

  // Neither is simultaneous, so one stops the other.
  await list.getByRole('button', { name: 'Start Fix bugs' }).click()
  await expect(list.getByRole('button', { name: 'Pause Fix bugs' })).toBeVisible()
  await expect(list.getByRole('button', { name: 'Start Write docs' })).toBeVisible()

  await list.getByRole('checkbox', { name: 'Complete Fix bugs' }).click()
  await expect(page.getByRole('status')).toContainText('Fix bugs completed.')
  await expect(list.getByRole('button', { name: 'Start Fix bugs' })).toBeDisabled()
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(list.getByRole('button', { name: 'Start Fix bugs' })).toBeEnabled()
})

test('asks before completing a task with open subtasks', async ({ app: { page } }) => {
  await createJob(page, 'Acme')
  await createTask(page, 'Release')
  await page.getByLabel('New subtask').fill('Changelog')
  await page.getByRole('button', { name: 'Add', exact: true }).click()
  const main = page.getByRole('main')
  await main.getByRole('button', { name: 'Start Changelog' }).click()
  await expect(main.getByRole('button', { name: 'Pause Release' })).toBeVisible()

  await main.getByRole('checkbox', { name: 'Complete Release' }).click()
  await expect(page.getByRole('dialog')).toContainText('Changelog')
  await page.getByRole('button', { name: 'Complete all' }).click()
  await expect(main.getByRole('checkbox', { name: 'Complete Changelog' })).toBeChecked()
})

test('adds, corrects and deletes a session', async ({ app: { page } }) => {
  await createJob(page, 'Acme')
  await createTask(page, 'Write docs')
  const panel = page.getByRole('complementary')
  await panel.getByRole('button', { name: 'Add session' }).click()
  await panel.getByLabel('Start', { exact: true }).fill('2026-01-05T09:00:00')
  await panel.getByLabel('End').fill('2026-01-05T08:00:00')
  await panel.getByRole('button', { name: 'Save session' }).click()
  await expect(panel.getByRole('alert')).toHaveText('The end has to be after the start.')
  await panel.getByLabel('End').fill('2026-01-05T11:30:00')
  await panel.getByRole('button', { name: 'Save session' }).click()
  await expect(panel.locator('.big-clock')).toHaveText('2:30:00')

  await panel.getByRole('button', { name: /^Edit session/ }).click()
  await panel.getByLabel('End').fill('2026-01-05T10:00:00')
  await panel.getByRole('button', { name: 'Save session' }).click()
  await expect(panel.locator('.big-clock')).toHaveText('1:00:00')

  await panel.getByRole('button', { name: /^Delete session/ }).click()
  await page.getByRole('button', { name: 'Delete session', exact: true }).click()
  await expect(panel.locator('.big-clock')).toHaveText('0:00:00')
})

test('keeps everything after a crash', async ({ app }) => {
  await createJob(app.page, 'Acme')
  await createTask(app.page, 'Write docs')
  const page = await app.crash()
  await expect(page.getByRole('button', { name: 'Write docs', exact: true })).toBeVisible()
})

test('keeps notes with clickable links', async ({ app: { page, electron } }) => {
  await electron.evaluate(({ shell }) => {
    const opened: string[] = []
    Object.assign(globalThis, { opened })
    shell.openExternal = async (url) => void opened.push(url)
  })
  await createJob(page, 'Acme')
  await createTask(page, 'Write docs')
  const panel = page.getByRole('complementary')
  await page.getByRole('main').getByRole('checkbox', { name: 'Complete Write docs' }).click()

  await panel.getByRole('button', { name: 'Add notes' }).click()
  await panel
    .getByRole('textbox', { name: 'Notes' })
    .fill('Sent for review:\nhttps://example.com/1')
  await panel.getByRole('button', { name: 'Save notes' }).click()
  await expect(panel.locator('.notes')).toHaveText('Sent for review:\nhttps://example.com/1')
  await expect(page.getByRole('main').getByRole('img', { name: 'Has notes' })).toBeVisible()

  await panel.getByRole('link', { name: 'https://example.com/1' }).click()
  await expect
    .poll(() => electron.evaluate(() => (globalThis as unknown as { opened: string[] }).opened))
    .toEqual(['https://example.com/1'])

  await panel.getByRole('button', { name: 'Edit notes' }).click()
  await panel.getByRole('textbox', { name: 'Notes' }).fill('Something else')
  await panel.getByRole('button', { name: 'Cancel' }).click()
  await expect(panel.locator('.notes')).toContainText('Sent for review')
})
