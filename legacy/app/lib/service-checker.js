/**
 * Lightweight service health checker — local stack + VPS.
 * Pure Node.js built-ins, no npm deps. Probed endpoints verified live 2026-06-08.
 * A received response (incl. 401/403/405) counts as reachable; only connection
 * errors / timeouts count as down. HEAD is avoided (405s on :8888, hangs Caddy).
 */
const http  = require('http')
const https = require('https')
const { EventEmitter } = require('events')

const emitter = new EventEmitter()

const SERVICES = [
  { id: 'router',   name: 'LLM Router',  url: 'http://localhost:8888/v1/models' },          // primary AI layer
  { id: 'ollama',   name: 'Ollama',      url: 'http://localhost:11434/api/tags' },           // local models
  { id: 'vps-feed', name: 'VPS Feed',    url: 'http://100.93.16.81/feeds/atlas_data.json' }, // public 200
  { id: 'odoo',     name: 'Odoo',        url: 'http://100.93.16.81:8069/web/health' },
  { id: 'mesh',     name: 'MeshCentral', url: 'https://100.93.16.81:4433/', insecure: true },// self-signed
]

const statuses = {}
SERVICES.forEach(s => { statuses[s.id] = { ...s, status: 'checking', latency_ms: null, last_checked: null } })

function checkOne(svc) {
  return new Promise(resolve => {
    const t0 = Date.now()
    let u
    try { u = new URL(svc.url) } catch { statuses[svc.id] = { ...svc, status: 'down', latency_ms: null, last_checked: Date.now() }; return resolve(statuses[svc.id]) }
    const isHttps = u.protocol === 'https:'
    const lib = isHttps ? https : http
    const opts = {
      hostname: u.hostname,
      port: u.port || (isHttps ? 443 : 80),
      path: (u.pathname || '/') + (u.search || ''),
      method: 'GET',
      timeout: 2500,
    }
    if (isHttps && svc.insecure) opts.rejectUnauthorized = false
    const req = lib.request(opts, res => {
      res.resume() // drain so the socket can close
      const latency = Date.now() - t0
      // any received status < 500 (incl 401/403/405) = reachable; >=500 = down
      statuses[svc.id] = { ...svc, status: res.statusCode < 500 ? 'up' : 'down', code: res.statusCode, latency_ms: latency, last_checked: Date.now() }
      resolve(statuses[svc.id])
    })
    req.on('error', () => { statuses[svc.id] = { ...svc, status: 'down', latency_ms: null, last_checked: Date.now() }; resolve(statuses[svc.id]) })
    req.on('timeout', () => { req.destroy() })
    req.end()
  })
}

async function checkAll() {
  await Promise.all(SERVICES.map(checkOne))
  emitter.emit('update', { ...statuses })
  return { ...statuses }
}

let timer = null
function start() {
  checkAll()
  timer = setInterval(checkAll, 30_000)
}
function stop() { if (timer) clearInterval(timer) }

module.exports = {
  start, stop,
  getStatus:    (id) => statuses[id],
  getAllStatus: ()   => ({ ...statuses }),
  onUpdate:     (cb) => emitter.on('update', cb),
}
