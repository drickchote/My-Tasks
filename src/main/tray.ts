import { Menu, nativeImage, Tray, type MenuItemConstructorOptions } from 'electron'
import idleIcon from '../../resources/tray-idle.png?asset'
import runningIcon from '../../resources/tray-running.png?asset'
import type { Service } from './service'

interface TrayActions {
  showWindow: () => void
  toggle: () => void
  quit: () => void
}

/** Returns a function that brings the tray up to date. */
export function createTray(service: Service, actions: TrayActions): () => void {
  const icons = {
    running: nativeImage.createFromPath(runningIcon).resize({ height: 22 }),
    idle: nativeImage.createFromPath(idleIcon).resize({ height: 22 })
  }
  const tray = new Tray(icons.idle)
  tray.on('click', actions.showWindow)
  let shown = ''

  return () => {
    const { running, next, recent, breaks, needsAnswer } = service.trayState()
    const state = JSON.stringify([running, next, recent, breaks, needsAnswer])
    // Replacing the menu closes it, so leave it alone until something changes.
    if (state === shown) return
    shown = state

    const start = (tasks: { id: number; name: string }[]): MenuItemConstructorOptions[] =>
      tasks.map(({ id, name }) => ({ label: name, click: () => service.startTask(id) }))
    const template: MenuItemConstructorOptions[] = needsAnswer
      ? [{ label: 'A timer was left running…', click: actions.showWindow }]
      : [
          ...(running.length === 0
            ? [{ label: 'No timer running', enabled: false }]
            : running.map((label) => ({ label, enabled: false }))),
          ...(running.length > 0 ? [{ label: 'Pause', click: actions.toggle }] : []),
          ...(running.length === 0 && next.length > 0
            ? [{ label: `Resume ${next.join(' and ')}`, click: actions.toggle }]
            : []),
          { type: 'separator' },
          { label: 'Start task', submenu: start(recent), enabled: recent.length > 0 },
          { label: 'Take a break', submenu: start(breaks), enabled: breaks.length > 0 }
        ]
    template.push(
      { type: 'separator' },
      { label: 'Open My Tasks', click: actions.showWindow },
      { label: 'Quit', click: actions.quit }
    )
    tray.setImage(running.length > 0 ? icons.running : icons.idle)
    tray.setToolTip(running.length > 0 ? running.join('\n') : 'My Tasks')
    tray.setContextMenu(Menu.buildFromTemplate(template))
  }
}
