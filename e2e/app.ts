import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { _electron, test as base, type ElectronApplication, type Page } from '@playwright/test'

export interface App {
  page: Page
  electron: ElectronApplication
  dataDir: string
  /** Kills the app, runs `between` and opens it again with the same data. */
  crash(between?: () => void): Promise<Page>
}

/** The built app, without a visible window and with its own empty database. */
export const test = base.extend<{ app: App }>({
  app: async ({}, use) => {
    const dataDir = mkdtempSync(join(tmpdir(), 'mytasks-e2e-'))
    const launch = async (): Promise<Pick<App, 'electron' | 'page'>> => {
      const electron = await _electron.launch({
        args: ['--ozone-platform=headless', '.'],
        env: {
          ...process.env,
          MYTASKS_DATA_DIR: dataDir,
          // Keeps notifications and the tray icon off the real desktop.
          DBUS_SESSION_BUS_ADDRESS: 'disabled:'
        } as Record<string, string>
      })
      const page = await electron.firstWindow()
      // The headless screen is smaller than the app's default window.
      await page.setViewportSize({ width: 1120, height: 800 })
      return { electron, page }
    }
    const app: App = {
      ...(await launch()),
      dataDir,
      crash: async (between) => {
        const closed = app.electron.waitForEvent('close')
        app.electron.process().kill('SIGKILL')
        await closed
        between?.()
        Object.assign(app, await launch())
        return app.page
      }
    }
    await use(app)
    await app.electron.close()
    rmSync(dataDir, { recursive: true })
  }
})

export { expect } from '@playwright/test'

export async function createJob(page: Page, name: string, color?: string): Promise<void> {
  await page
    .getByRole('button', { name: /^(New job|Create a job)$/ })
    .first()
    .click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Name').fill(name)
  if (color) await dialog.getByRole('radio', { name: color }).check()
  await dialog.getByRole('button', { name: 'Create job' }).click()
  await dialog.waitFor({ state: 'hidden' })
}

export async function createTask(
  page: Page,
  name: string,
  { job, simultaneous = false }: { job?: string; simultaneous?: boolean } = {}
): Promise<void> {
  await page.getByRole('button', { name: 'New task' }).click()
  const panel = page.getByRole('complementary', { name: 'New task' })
  await panel.getByLabel('Name', { exact: true }).fill(name)
  if (job) await panel.getByLabel('Job').selectOption(job)
  if (simultaneous) await panel.getByLabel('Simultaneous').check()
  await panel.getByRole('button', { name: 'Create task' }).click()
  await page.getByRole('complementary', { name: `Details of ${name}` }).waitFor()
}
