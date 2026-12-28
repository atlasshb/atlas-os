/**
 * Hybrid endpoint resolver — builds endpoints from nav.json.
 * file-based panels → file://, vps-only → s.vps, local-pref → probe local then vps.
 * Emits 'endpoints-changed' (deep-copied) when any url OR mode changes.
 */
const http  = require('http')
const https = require('https')
const path  = require('path')
const { EventEmitter } = require('events')
const nav = require('../renderer/nav.json')

const emitter = new EventEmitter()
const state = {}   // id -> { url, mode: 'local'|'vps'|'offline', label, icon }

function probe(url, timeoutMs = 500) {
  return new Promise(resolve => {
    let u
    try { u = new URL(url) } catch { return resolve(false) }
    const isHttps = u.protocol === 'https:'
    const lib = isHttps ? https : http
    const opts = {
      hostname: u.hostname,
      port: u.port || (isHttps ? 443 : 80),
      path: u.pathname || '/',
      method: 'GET',
      timeout: timeoutMs,
    }
    if (isHttps) opts.rejectUnauthorized = false
    const req = lib.request(opts, res => { res.resume(); resolve(res.statusCode < 500) })
    req.on('error', () => resolve(false))
    req.on('timeout', () => { req.destroy(); resolve(false) })
    req.end()
  })
}

async function refresh() {
  let changed = false
  const base = path.dirname(__dirname)
  for (const group of nav) {
    for (const s of group.surfaces) {
      const prev = state[s.id]?.url
      const prevMode = state[s.id]?.mode
      let url = null, mode = 'offline'

      if (s.file) {
        const filePath = path.join(base, 'renderer', s.file)
        url  = `file://${filePath.replace(/\\/g, '/')}`
        mode = 'local'
      } else if (s.scope === 'local-only') {
        const up = s.local && await probe(s.local)
        url  = up ? s.local : null
        mode = up ? 'local' : 'offline'
      } else if (s.scope === 'vps-only' || !s.local) {
        url  = s.vps || null
        mode = url ? 'vps' : 'offline'
      } else {
        const up = s.local && await probe(s.local)
        if (up) { url = s.local; mode = 'local' }
        else if (s.vps) { url = s.vps; mode = 'vps' }
      }

      state[s.id] = { url, mode, label: s.label, icon: s.icon }
      if (prev !== url || prevMode !== mode) changed = true
    }
  }
  if (changed) emitter.emit('endpoints-changed', JSON.parse(JSON.stringify(state)))
  return state
}

let timer = null
async function start() {
  await refresh().catch(e => console.error('resolver refresh', e))
  timer = setInterval(() => refresh().catch(e => console.error('resolver refresh', e)), 30_000)
}
function stop() { if (timer) clearInterval(timer) }

module.exports = {
  start, stop,
  get: (id) => state[id] || { url: null, mode: 'offline' },
  getAll: () => JSON.parse(JSON.stringify(state)),
  on: (ev, cb) => emitter.on(ev, cb),
  off: (ev, cb) => emitter.off(ev, cb),
}
