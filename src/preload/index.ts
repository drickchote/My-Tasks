import { contextBridge, ipcRenderer } from 'electron'
import type { Bridge } from '../shared/api'

const bridge: Bridge = {
  call: (method, args) => ipcRenderer.invoke('api', method, args),
  onChange: (listener) => {
    const handler = (): void => listener()
    ipcRenderer.on('changed', handler)
    return () => ipcRenderer.off('changed', handler)
  }
}

contextBridge.exposeInMainWorld('bridge', bridge)
