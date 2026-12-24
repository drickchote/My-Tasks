import { writeFile } from 'node:fs/promises'
import { app, dialog, type BrowserWindow } from 'electron'
import { join } from 'node:path'
import { RuleError } from '../core/types'
import type { Api, Settings } from '../shared/api'
import { Service } from './service'
import type { ToggleShortcut } from './shortcut'

/** The service plus what needs the desktop: file dialogs and the global shortcut. */
export class DesktopApi extends Service implements Api {
  /** Set once at startup. */
  shortcut!: ToggleShortcut
  window: BrowserWindow | null = null

  override saveSettings(settings: Settings): void {
    const previous = this.settings().shortcut
    if (settings.shortcut !== previous && !this.shortcut.set(settings.shortcut)) {
      this.shortcut.set(previous)
      throw new RuleError("This shortcut isn't available. Try another one.")
    }
    super.saveSettings(settings)
  }

  async exportCsv(from: number | null, to: number | null): Promise<boolean> {
    const options = {
      defaultPath: join(app.getPath('documents'), 'my-tasks.csv'),
      filters: [{ name: 'CSV', extensions: ['csv'] }]
    }
    const { canceled, filePath } = this.window
      ? await dialog.showSaveDialog(this.window, options)
      : await dialog.showSaveDialog(options)
    if (canceled || !filePath) return false
    try {
      await writeFile(filePath, this.csv(from, to))
    } catch (error) {
      console.error(error)
      throw new RuleError(`The file couldn't be saved to ${filePath}.`)
    }
    return true
  }
}
