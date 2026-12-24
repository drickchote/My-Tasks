import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createJob, createTask, expect, test } from './app'

test('keeps timing in the background when the window is closed', async ({ app }) => {
  const { page, electron } = app
  await createJob(page, 'Acme')
  await createTask(page, 'Write docs')
  await page.getByRole('main').getByRole('button', { name: 'Start Write docs' }).click()
  await electron.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close())
  const isVisible = (): Promise<boolean> =>
    electron.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isVisible())
  expect(await isVisible()).toBe(false)

  // Opening the app again brings the same window back.
  await electron.evaluate(({ app }) => app.emit('second-instance'))
  expect(await isVisible()).toBe(true)
  await expect(page.getByRole('main').getByRole('button', { name: /^Pause/ })).toBeVisible()
})

test('exports sessions to a CSV file', async ({ app: { page, electron, dataDir } }) => {
  await createJob(page, 'Acme')
  await createTask(page, 'Write docs')
  await page.getByRole('button', { name: 'Add session' }).click()
  await page.getByRole('button', { name: 'Save session' }).click()
  await expect(page.getByRole('button', { name: 'Save session' })).toBeHidden()

  const filePath = join(dataDir, 'export.csv')
  await electron.evaluate(({ dialog }, filePath) => {
    dialog.showSaveDialog = () => Promise.resolve({ canceled: false, filePath })
  }, filePath)
  await page.getByRole('button', { name: 'Report' }).click()
  await page.getByRole('button', { name: 'Export all' }).click()
  await expect.poll(() => existsSync(filePath)).toBe(true)
  expect(readFileSync(filePath, 'utf8')).toMatch(/Acme,Write docs,,work,.*,60\.00,manual,yes/)
})

test('changes the shortcut and the idle limit', async ({ app: { page, electron } }) => {
  const isRegistered = (accelerator: string): Promise<boolean> =>
    electron.evaluate(({ globalShortcut }, a) => globalShortcut.isRegistered(a), accelerator)
  expect(await isRegistered('CommandOrControl+Alt+P')).toBe(true)

  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByLabel('Ask about running timers after').fill('25')
  const shortcut = page.getByLabel('Shortcut to pause and resume from any app')
  await shortcut.press('k')
  await expect(shortcut).toHaveValue('Ctrl+Alt+P')
  await shortcut.press('Control+Shift+K')
  await expect(shortcut).toHaveValue('Ctrl+Shift+K')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('dialog')).toBeHidden()
  expect(await isRegistered('CommandOrControl+Shift+K')).toBe(true)
  expect(await isRegistered('CommandOrControl+Alt+P')).toBe(false)

  await page.getByRole('button', { name: 'Settings' }).click()
  await expect(page.getByLabel('Ask about running timers after')).toHaveValue('25')
})
