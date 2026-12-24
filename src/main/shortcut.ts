import { globalShortcut } from 'electron'

/** The shortcut that pauses and resumes from any app. */
export class ToggleShortcut {
  constructor(private readonly onPress: () => void) {}

  /** Replaces the current shortcut. An empty one leaves none. Returns whether it worked. */
  set(accelerator: string): boolean {
    globalShortcut.unregisterAll()
    if (accelerator === '') return true
    try {
      return globalShortcut.register(accelerator, this.onPress)
    } catch {
      // Electron throws when it can't parse the accelerator.
      return false
    }
  }
}
