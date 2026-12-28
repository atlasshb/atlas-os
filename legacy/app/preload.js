// Atlas OS preload — secure contextBridge. Renderer runs with contextIsolation:true
// + nodeIntegration:false; it can ONLY reach the whitelisted channels below.
// All privileged ops (SSH, file read, WebDAV, local-model calls) are main-process only.
const { contextBridge, ipcRenderer } = require('electron')

const INVOKE = [
  // shell + nav
  'get-nav', 'get-endpoints', 'get-services', 'open-external', 'open-devtools',
  // config
  'get-config',
  // local models / chat
  'list-models', 'chat',
  // push-context to VPS
  'push-context', 'delete-context-key',
  // dashboard feeds
  'get-feed',
  // nextcloud files
  'pick-file', 'nextcloud-upload',
]
const SEND = ['win-close', 'win-minimize', 'win-maximize']
const ON   = ['endpoints-changed', 'services-changed', 'activate-tab', 'reload-active']

contextBridge.exposeInMainWorld('atlas', {
  platform: process.platform,
  invoke: (ch, ...args) => INVOKE.includes(ch) ? ipcRenderer.invoke(ch, ...args) : Promise.reject(new Error('blocked invoke: ' + ch)),
  send:   (ch, ...args) => { if (SEND.includes(ch)) ipcRenderer.send(ch, ...args) },
  on:     (ch, cb)      => { if (ON.includes(ch)) ipcRenderer.on(ch, (_e, ...a) => cb(...a)) },
})
