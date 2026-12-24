import type { AsyncApi, Bridge } from '../../shared/api'

declare global {
  interface Window {
    bridge: Bridge
  }
}

/** Calls the main process. A rejected call carries a message meant for the user. */
export const api = new Proxy({} as AsyncApi, {
  get:
    (_, method: string) =>
    async (...args: unknown[]) => {
      const response = await window.bridge.call(method, args)
      if (!response.ok) throw new Error(response.error)
      return response.value
    }
})

export const errorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : String(error)
