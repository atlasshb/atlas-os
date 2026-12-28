const {
  app, BrowserWindow, ipcMain, shell, Menu, Tray,
  nativeImage, globalShortcut, screen, dialog
} = require('electron')
const path    = require('path')
const fs      = require('fs')
const os      = require('os')
const http    = require('http')
const https   = require('https')
const { spawn } = require('child_process')
const resolver = require('./lib/resolver')
const checker  = require('./lib/service-checker')
const nav      = require('./renderer/nav.json')

let win, tray
app.isQuitting = false

// ── Config (Nextcloud creds etc.) — read from ~/.config/atlas/atlas-os.config.json
// Secrets live ONLY in that file, never in code. Missing/empty = features degrade gracefully.
const CONFIG_PATH = path.join(os.homedir(), '.config', 'atlas', 'atlas-os.config.json')
function readConfig() {
  try { return JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8')) }
  catch { return { nextcloud: { base_url: '', username: '', app_password: '', upload_dir: 'AtlasOS-Uploads' } } }
}

// SSH target: matches the working ~/.ssh config alias `atlas-01` (key id_ed25519).
const SSH_ALIAS = 'atlas-01'
// Public VPS for HTTP feed fallback.
const VPS_PUBLIC = 'http://178.105.85.200'
// Local model backends.
const OLLAMA_BASE = 'http://localhost:11434'
const ROUTER_BASE = 'http://localhost:8888/v1'

// Hosts the shell is allowed to navigate to / attach webviews from.
const ALLOW_PREFIXES = [
  'file://',
  'http://100.93.16.81', 'https://100.93.16.81',   // tailnet VPS
  'http://178.105.85.200', 'https://178.105.85.200',// public VPS
  'http://localhost:8888', 'http://localhost:11434',// local AI
  'http://localhost:7000', 'http://127.0.0.1:7000', // Odysseus (Atlas Reality) workspace
  'http://localhost:7720', 'http://127.0.0.1:7720', // OpenCode web server
]
const allowed = (url) =>
  ALLOW_PREFIXES.some(p => (url || '').startsWith(p)) ||
  /^https?:\/\/([a-z0-9-]+\.)?atlascorporation\.nl/i.test(url || '')

// ── tiny HTTP helpers (Node built-ins, no deps) ────────────────────────────────
function httpJson(url, { method = 'GET', body = null, headers = {}, timeout = 60000, insecure = false } = {}) {
  return new Promise((resolve, reject) => {
    let u
    try { u = new URL(url) } catch (e) { return reject(e) }
    const lib = u.protocol === 'https:' ? https : http
    const opts = {
      hostname: u.hostname,
      port: u.port || (u.protocol === 'https:' ? 443 : 80),
      path: (u.pathname || '/') + (u.search || ''),
      method, headers: { ...headers }, timeout,
    }
    if (u.protocol === 'https:' && insecure) opts.rejectUnauthorized = false
    const data = body == null ? null : (typeof body === 'string' ? body : JSON.stringify(body))
    if (data != null) {
      opts.headers['Content-Length'] = Buffer.byteLength(data)
      if (!opts.headers['Content-Type']) opts.headers['Content-Type'] = 'application/json'
    }
    const req = lib.request(opts, res => {
      let buf = ''
      res.on('data', d => buf += d)
      res.on('end', () => resolve({ status: res.statusCode, body: buf }))
    })
    req.on('error', reject)
    req.on('timeout', () => { req.destroy(new Error('timeout')) })
    if (data != null) req.write(data)
    req.end()
  })
}

// Raw HTTP request for binary bodies (WebDAV PUT/MKCOL). Returns {status, body}.
function httpRaw(url, { method, headers = {}, bodyBuffer = null, timeout = 120000, insecure = false } = {}) {
  return new Promise((resolve, reject) => {
    let u
    try { u = new URL(url) } catch (e) { return reject(e) }
    const lib = u.protocol === 'https:' ? https : http
    const opts = {
      hostname: u.hostname,
      port: u.port || (u.protocol === 'https:' ? 443 : 80),
      path: (u.pathname || '/') + (u.search || ''),
      method, headers: { ...headers }, timeout,
    }
    if (u.protocol === 'https:' && insecure) opts.rejectUnauthorized = false
    if (bodyBuffer) opts.headers['Content-Length'] = bodyBuffer.length
    const req = lib.request(opts, res => {
      let buf = ''
      res.on('data', d => buf += d)
      res.on('end', () => resolve({ status: res.statusCode, body: buf }))
    })
    req.on('error', reject)
    req.on('timeout', () => { req.destroy(new Error('timeout')) })
    if (bodyBuffer) req.write(bodyBuffer)
    req.end()
  })
}

// ── SSH helper — mirrors atlas_mcp_server._ssh (BatchMode, key auth) ────────────
function ssh(remoteCmd, timeoutMs = 20000) {
  return new Promise((resolve) => {
    const args = ['-o', 'BatchMode=yes', '-o', 'ConnectTimeout=10', SSH_ALIAS, remoteCmd]
    const p = spawn('ssh', args, { windowsHide: true })
    let out = '', err = '', done = false
    const finish = (ok, extra = {}) => { if (done) return; done = true; resolve({ ok, stdout: out, stderr: err, ...extra }) }
    const timer = setTimeout(() => { try { p.kill() } catch {} finish(false, { error: 'ssh timeout' }) }, timeoutMs)
    p.stdout.on('data', d => out += d)
    p.stderr.on('data', d => err += d)
    p.on('error', (e) => { clearTimeout(timer); finish(false, { error: e.message }) })
    p.on('close', (code) => { clearTimeout(timer); finish(code === 0, { code }) })
  })
}

// ── Window ────────────────────────────────────────────────────────────────────
function createWindow() {
  win = new BrowserWindow({
    width: 1440, height: 900,
    minWidth: 1040, minHeight: 660,
    backgroundColor: '#0d1117',
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    frame: process.platform !== 'darwin',
    webPreferences: {
      // Hardened: renderer is isolated, no Node. All privileged ops (SSH, file read,
      // WebDAV, model calls) go through the whitelisted contextBridge in preload.js.
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,               // preload needs Node to build the bridge; renderer stays isolated
      webviewTag: true,
      webSecurity: true,
    },
    title: 'Atlas OS',
    icon: path.join(__dirname, 'renderer', 'assets', 'icon.png'),
  })

  win.loadFile(path.join(__dirname, 'renderer', 'index.html'))

  const stateFile = path.join(app.getPath('userData'), 'window-state.json')
  try {
    const s = JSON.parse(fs.readFileSync(stateFile, 'utf8'))
    if (s.bounds && boundsVisible(s.bounds)) win.setBounds(s.bounds)
    if (s.maximized) win.maximize()
  } catch {}

  win.on('close', (e) => {
    if (!app.isQuitting) { e.preventDefault(); saveWindowState(); win.hide(); return }
    saveWindowState()
  })
}

function boundsVisible(b) {
  try {
    return screen.getAllDisplays().some(d => {
      const w = d.workArea
      return b.x < w.x + w.width && b.x + b.width > w.x && b.y < w.y + w.height && b.y + b.height > w.y
    })
  } catch { return false }
}
function saveWindowState() {
  if (!win || win.isDestroyed()) return
  const stateFile = path.join(app.getPath('userData'), 'window-state.json')
  try { fs.writeFileSync(stateFile, JSON.stringify({ bounds: win.getBounds(), maximized: win.isMaximized() })) } catch {}
}

// ── System Tray ───────────────────────────────────────────────────────────────
function createTray() {
  const iconPath = path.join(__dirname, 'renderer', 'assets', 'tray.png')
  const img = fs.existsSync(iconPath)
    ? nativeImage.createFromPath(iconPath).resize({ width: 16, height: 16 })
    : nativeImage.createEmpty()

  tray = new Tray(img)
  tray.setToolTip('Atlas OS')

  const TABS = [
    { id: 'chat',      label: '💬 Chat' },
    { id: 'dashboard', label: '📊 Dashboard' },
    { id: 'files',     label: '📁 Files' },
    { id: 'workspace', label: '🚀 Workspace' },
  ]
  const menuItems = [
    { label: 'Open Atlas OS', click: () => { win?.show(); win?.focus() } },
    { type: 'separator' },
    ...TABS.map(t => ({ label: t.label, click: () => { win?.show(); win?.focus(); win?.webContents.send('activate-tab', t.id) } })),
    { type: 'separator' },
    { label: 'Quit', click: () => { app.isQuitting = true; app.quit() } },
  ]
  tray.setContextMenu(Menu.buildFromTemplate(menuItems))
  tray.on('double-click', () => { win?.show(); win?.focus() })
}

// ── App Menu ──────────────────────────────────────────────────────────────────
function buildMenu() {
  const viewExtra = []
  if (!app.isPackaged) viewExtra.push({ label: 'Toggle DevTools', accelerator: 'CmdOrCtrl+Shift+I', click: () => win?.webContents.toggleDevTools() })
  const template = [
    {
      label: 'Atlas',
      submenu: [
        { label: 'About Atlas OS', role: 'about' },
        { type: 'separator' },
        { label: 'Quit', click: () => { app.isQuitting = true; app.quit() } },
      ]
    },
    {
      label: 'View',
      submenu: [
        { label: 'Reload', accelerator: 'CmdOrCtrl+R', click: () => win?.webContents.send('reload-active') },
        ...viewExtra,
        { type: 'separator' },
        { label: '💬 Chat',      click: () => win?.webContents.send('activate-tab', 'chat') },
        { label: '📊 Dashboard', click: () => win?.webContents.send('activate-tab', 'dashboard') },
        { label: '📁 Files',     click: () => win?.webContents.send('activate-tab', 'files') },
        { label: '🚀 Workspace', click: () => win?.webContents.send('activate-tab', 'workspace') },
      ]
    },
    { label: 'Window', submenu: [ { role: 'minimize' }, { role: 'zoom' }, { type: 'separator' }, { role: 'front' } ] },
  ]
  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}

// ── IPC Handlers ──────────────────────────────────────────────────────────────
function setupIPC() {
  // shell + nav
  ipcMain.handle('get-nav',        ()      => nav)
  ipcMain.handle('get-endpoints',  ()      => resolver.getAll())
  ipcMain.handle('get-services',   ()      => checker.getAllStatus())
  ipcMain.handle('open-external',  (_, u)  => {
    try { const url = new URL(u); if (['http:', 'https:', 'mailto:'].includes(url.protocol)) return shell.openExternal(u) } catch {}
    return false
  })
  ipcMain.handle('open-devtools',  ()      => { if (!app.isPackaged) win?.webContents.openDevTools() })

  // ── config (Nextcloud presence; never returns the password to the renderer) ──
  ipcMain.handle('get-config', () => {
    const c = readConfig()
    const nc = c.nextcloud || {}
    return {
      nextcloud: {
        configured: !!(nc.base_url && nc.username && nc.app_password),
        base_url: nc.base_url || '',
        username: nc.username || '',
        upload_dir: nc.upload_dir || 'AtlasOS-Uploads',
        config_path: CONFIG_PATH,
      }
    }
  })

  // ── LOCAL MODELS ──────────────────────────────────────────────────────────
  // List available models from ollama + the :8888 router. Used by the chat dropdown.
  ipcMain.handle('list-models', async () => {
    const models = []
    // Router pseudo-models first (the operator's intended aliases)
    try {
      const r = await httpJson(`${ROUTER_BASE}/models`, { timeout: 4000 })
      if (r.status === 200) {
        const j = JSON.parse(r.body)
        ;(j.data || []).forEach(m => models.push({
          id: m.id, label: m.description || m.id, backend: 'router',
          local: /free|code|fast|qwen|phi3|auto/i.test(m.id),
        }))
      }
    } catch {}
    // Ollama models
    try {
      const r = await httpJson(`${OLLAMA_BASE}/api/tags`, { timeout: 4000 })
      if (r.status === 200) {
        const j = JSON.parse(r.body)
        ;(j.models || []).forEach(m => models.push({
          id: m.name, label: m.name, backend: 'ollama', local: true,
        }))
      }
    } catch {}
    return { models }
  })

  // Chat completion. Routes to ollama or the :8888 router based on `backend`.
  // Local backends are FREE (€0). Returns { ok, reply, model, backend, local, elapsed_s }.
  ipcMain.handle('chat', async (_e, { backend, model, messages }) => {
    const t0 = Date.now()
    try {
      if (backend === 'ollama') {
        const r = await httpJson(`${OLLAMA_BASE}/api/chat`, {
          method: 'POST', timeout: 180000,
          body: { model, messages, stream: false },
        })
        if (r.status !== 200) return { ok: false, error: `ollama ${r.status}: ${r.body.slice(0, 200)}` }
        const j = JSON.parse(r.body)
        return { ok: true, reply: j.message?.content || '', model, backend: 'ollama', local: true, elapsed_s: ((Date.now()-t0)/1000).toFixed(1) }
      } else {
        // router (:8888) — OpenAI-compatible
        const r = await httpJson(`${ROUTER_BASE}/chat/completions`, {
          method: 'POST', timeout: 180000,
          body: { model, messages },
        })
        if (r.status !== 200) return { ok: false, error: `router ${r.status}: ${r.body.slice(0, 200)}` }
        const j = JSON.parse(r.body)
        const reply = j.choices?.[0]?.message?.content || ''
        const usedModel = j.model || model
        const isLocal = /free|code|fast|qwen|phi3/i.test(usedModel)
        return { ok: true, reply, model: usedModel, backend: 'router', local: isLocal, elapsed_s: ((Date.now()-t0)/1000).toFixed(1) }
      }
    } catch (e) {
      return { ok: false, error: e.message }
    }
  })

  // ── PUSH CONTEXT TO VPS ─────────────────────────────────────────────────────
  // Mirrors atlas_mcp_server.atlas_context_save: read /opt/atlas/context/context.json,
  // merge in {key: value}, write back over SSH. value is a JSON string (conversation/notes).
  ipcMain.handle('push-context', async (_e, { key, value }) => {
    if (!key) return { ok: false, error: 'missing key' }
    const read = await ssh('mkdir -p /opt/atlas/context && cat /opt/atlas/context/context.json 2>/dev/null || echo "{}"', 15000)
    if (!read.ok && !read.stdout) return { ok: false, error: read.error || read.stderr || 'ssh read failed' }
    let ctx = {}
    try { ctx = JSON.parse((read.stdout || '{}').trim() || '{}') } catch { ctx = {} }
    ctx[key] = value
    // write back via base64 (avoids any shell-escaping issues with arbitrary content)
    const b64 = Buffer.from(JSON.stringify(ctx, null, 0), 'utf8').toString('base64')
    const write = await ssh(`echo ${b64} | base64 -d > /opt/atlas/context/context.json && echo WROTE_OK`, 20000)
    if (!write.ok || !/WROTE_OK/.test(write.stdout)) {
      return { ok: false, error: write.error || write.stderr || 'ssh write failed' }
    }
    return { ok: true, saved: key, total_entries: Object.keys(ctx).length, path: '/opt/atlas/context/context.json' }
  })

  // Delete a context key (used by the in-app self-test to clean up its test key).
  ipcMain.handle('delete-context-key', async (_e, { key }) => {
    if (!key) return { ok: false, error: 'missing key' }
    const read = await ssh('cat /opt/atlas/context/context.json 2>/dev/null || echo "{}"', 15000)
    let ctx = {}
    try { ctx = JSON.parse((read.stdout || '{}').trim() || '{}') } catch { ctx = {} }
    if (!(key in ctx)) return { ok: true, removed: false }
    delete ctx[key]
    const b64 = Buffer.from(JSON.stringify(ctx, null, 0), 'utf8').toString('base64')
    const write = await ssh(`echo ${b64} | base64 -d > /opt/atlas/context/context.json && echo WROTE_OK`, 20000)
    return { ok: write.ok && /WROTE_OK/.test(write.stdout), removed: true }
  })

  // ── DASHBOARD FEEDS ─────────────────────────────────────────────────────────
  // Read VPS feeds. Tries public HTTP first (fast), falls back to SSH read of
  // /opt/atlas/setup/<name>.json (reliable; some feeds 403 over public HTTP).
  ipcMain.handle('get-feed', async (_e, name) => {
    const safe = String(name || '').replace(/[^a-z0-9_-]/gi, '')
    if (!safe) return { ok: false, error: 'bad feed name' }
    try {
      const r = await httpJson(`${VPS_PUBLIC}/feeds/${safe}.json`, { timeout: 5000 })
      if (r.status === 200) { return { ok: true, source: 'http', data: JSON.parse(r.body) } }
    } catch {}
    const res = await ssh(`cat /opt/atlas/setup/${safe}.json 2>/dev/null || echo "__MISSING__"`, 15000)
    if (res.ok && res.stdout && !/__MISSING__/.test(res.stdout)) {
      try { return { ok: true, source: 'ssh', data: JSON.parse(res.stdout) } }
      catch (e) { return { ok: false, error: 'parse error: ' + e.message } }
    }
    return { ok: false, error: res.error || 'feed not found (http 403 / ssh missing)' }
  })

  // ── NEXTCLOUD WEBDAV UPLOAD ──────────────────────────────────────────────────
  ipcMain.handle('pick-file', async () => {
    const r = await dialog.showOpenDialog(win, { properties: ['openFile'] })
    if (r.canceled || !r.filePaths.length) return { ok: false, canceled: true }
    const p = r.filePaths[0]
    let size = 0
    try { size = fs.statSync(p).size } catch {}
    return { ok: true, path: p, name: path.basename(p), size }
  })

  ipcMain.handle('nextcloud-upload', async (_e, { filePath }) => {
    const cfg = readConfig().nextcloud || {}
    if (!cfg.base_url || !cfg.username || !cfg.app_password) {
      return { ok: false, error: 'Nextcloud not configured — fill creds in atlas-os.config.json' }
    }
    if (!filePath || !fs.existsSync(filePath)) return { ok: false, error: 'file not found: ' + filePath }
    let data
    try { data = fs.readFileSync(filePath) } catch (e) { return { ok: false, error: 'read failed: ' + e.message } }

    const base = cfg.base_url.replace(/\/+$/, '')
    const user = cfg.username
    const dir  = (cfg.upload_dir || 'AtlasOS-Uploads').replace(/^\/+|\/+$/g, '')
    const fileName = path.basename(filePath)
    const auth = 'Basic ' + Buffer.from(`${user}:${cfg.app_password}`).toString('base64')
    const davRoot = `${base}/remote.php/dav/files/${encodeURIComponent(user)}`
    // Allow self-signed certs only on tailnet/internal hosts.
    const insecure = /(^https:\/\/(100\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.))|\.ts\.net|tailnet|\.local/i.test(base)

    // 1. Ensure remote dir (MKCOL is idempotent; 201=created, 405=exists)
    try {
      await httpRaw(`${davRoot}/${encodeURIComponent(dir)}`, {
        method: 'MKCOL', headers: { Authorization: auth }, insecure, timeout: 30000,
      })
    } catch (e) { /* non-fatal; PUT surfaces real errors */ }

    // 2. PUT the file
    const target = `${davRoot}/${encodeURIComponent(dir)}/${encodeURIComponent(fileName)}`
    try {
      const r = await httpRaw(target, {
        method: 'PUT', headers: { Authorization: auth, 'Content-Type': 'application/octet-stream' },
        bodyBuffer: data, insecure, timeout: 180000,
      })
      if (r.status >= 200 && r.status < 300) {
        return { ok: true, status: r.status, remote: `${dir}/${fileName}`, bytes: data.length }
      }
      if (r.status === 401) return { ok: false, error: '401 Unauthorized — check username / app_password' }
      return { ok: false, error: `WebDAV PUT failed (HTTP ${r.status})`, body: (r.body || '').slice(0, 200) }
    } catch (e) {
      return { ok: false, error: 'upload error: ' + e.message }
    }
  })

  // window controls
  ipcMain.on('win-minimize', () => win?.minimize())
  ipcMain.on('win-maximize', () => win?.isMaximized() ? win.unmaximize() : win.maximize())
  ipcMain.on('win-close',    () => win?.close())

  // live updates
  resolver.on('endpoints-changed', (eps)  => win?.webContents.send('endpoints-changed', eps))
  checker.onUpdate((svcs)                  => win?.webContents.send('services-changed', svcs))
}

// ── Web-contents / webview security guards ─────────────────────────────────────
function setupSecurity() {
  app.on('web-contents-created', (_e, contents) => {
    contents.setWindowOpenHandler(({ url }) => {
      if (/^https?:/.test(url)) shell.openExternal(url)
      return { action: 'deny' }
    })
    contents.on('will-navigate', (ev, url) => { if (!allowed(url)) ev.preventDefault() })
    contents.on('will-attach-webview', (ev, webPreferences, params) => {
      delete webPreferences.preload
      webPreferences.nodeIntegration = false
      webPreferences.contextIsolation = true
      if (!allowed(params.src || '')) ev.preventDefault()
    })
  })

  // MeshCentral self-signed cert — trust only that host:port
  app.on('certificate-error', (event, _wc, url, _error, _cert, callback) => {
    if (url.startsWith('https://100.93.16.81:4433')) { event.preventDefault(); callback(true) }
    else callback(false)
  })
}

// ── Global Shortcuts ──────────────────────────────────────────────────────────
function setupShortcuts() {
  globalShortcut.register('CommandOrControl+Shift+A', () => { win?.show(); win?.focus() })
}

// ── Bootstrap ─────────────────────────────────────────────────────────────────
const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
} else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.show(); win.focus() } })

  app.whenReady().then(async () => {
    setupSecurity()
    createWindow()
    createTray()
    buildMenu()
    setupIPC()
    setupShortcuts()
    resolver.start()
    checker.start()

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow()
      else win?.show()
    })
  })

  app.on('before-quit', () => { app.isQuitting = true; saveWindowState() })
  app.on('window-all-closed', () => { /* keep running in tray; quit only via tray/menu */ })
  app.on('will-quit', () => globalShortcut.unregisterAll())
}
