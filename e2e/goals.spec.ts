import { createJob, createTask, expect, test } from './app'

test('offers to resume what a break interrupted', async ({ app: { page } }) => {
  await createJob(page, 'Acme')
  await createTask(page, 'Write docs', { simultaneous: true })
  await createTask(page, 'Watch build', { simultaneous: true })
  const main = page.getByRole('main')
  await main.getByRole('button', { name: 'Start Write docs' }).click()
  await main.getByRole('button', { name: 'Start Watch build' }).click()
  await expect(main.getByRole('button', { name: /^Pause/ })).toHaveCount(2)

  await main.getByRole('button', { name: 'Start Short break' }).click()
  await expect(main.getByRole('region', { name: 'Break in progress' })).toContainText('left')
  await expect(main.getByRole('button', { name: /^Pause/ })).toHaveCount(0)
  await main.getByRole('button', { name: 'End break' }).click()
  await main.getByRole('button', { name: 'Resume Write docs and Watch build' }).click()
  await expect(main.getByRole('button', { name: /^Pause/ })).toHaveCount(2)
})

test('warns about goals that do not match, but saves them', async ({ app: { page } }) => {
  await page.getByRole('button', { name: 'Create a job' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Name').fill('Acme')
  await dialog.getByLabel('Daily goal, hours').fill('3')
  await dialog.getByLabel('Weekly goal, hours').fill('20')
  await expect(dialog.getByRole('status')).toContainText('leave 5h of the weekly goal uncovered')
  await dialog.getByRole('button', { name: 'Create job' }).click()
  const card = page.getByRole('region', { name: 'Acme', exact: true })
  await expect(card).toContainText('of 3h today')
  await expect(card).toContainText('Week: 0h of 20h')

  await page.getByRole('button', { name: 'Report' }).click()
  const row = page.getByRole('row', { name: /Acme/ })
  await expect(row.getByRole('cell').last()).toContainText('of 20h')
})
