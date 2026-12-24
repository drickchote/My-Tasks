import { ipcMain, type WebContents } from 'electron'
import { RuleError } from '../core/types'
import { isApiMethod, type Api, type ApiResponse } from '../shared/api'

export function serveApi(api: Api, isTrusted: (sender: WebContents) => boolean): void {
  ipcMain.handle('api', async (event, method: string, args: unknown[]): Promise<ApiResponse> => {
    if (!isTrusted(event.sender) || !isApiMethod(method))
      return { ok: false, error: 'Not allowed.' }
    try {
      const run = api[method] as (...args: unknown[]) => unknown
      return { ok: true, value: await run.apply(api, args) }
    } catch (error) {
      if (error instanceof RuleError) return { ok: false, error: error.message }
      console.error(`${method} failed`, error)
      return { ok: false, error: 'Something went wrong and nothing was saved.' }
    }
  })
}
