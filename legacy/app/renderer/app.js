/* Atlas OS — unified renderer. Runs isolated (no Node). All privileged ops go
   through window.atlas (preload contextBridge) → main-process IPC.
   Tabs: Chat · Dashboard · Files · Workspace. */
'use strict';

// ── state ──────────────────────────────────────────────────────────────────────
const state = {
  tab: 'chat',
  messages: [],                 // {role:'user'|'atlas', content, meta}
  models: [],                   // {id,label,backend,local}
  selectedKey: null,            // `${backend}::${id}`
  busy: false,
  ncConfig: null,
  pickedFile: null,             // {path,name,size}
  dashLoaded: false,
};

// Workspace surfaces — the real Atlas sites (fuse-to-portal doctrine: launchers, not new pages)
const WORKSPACE = [
  { ic:'🏠', nm:'Portal',      url:'http://178.105.85.200/portal.html',   scope:'command hub' },
  { ic:'🚀', nm:'Fleet',       url:'http://178.105.85.200/fleet.html',    scope:'mesh + POS' },
  { ic:'📟', nm:'POS Ops',     url:'http://178.105.85.200/pos.html',      scope:'venue cockpit' },
  { ic:'💰', nm:'Money',       url:'http://178.105.85.200/money.html',    scope:'finance recon' },
  { ic:'🏢', nm:'Odoo',        url:'http://100.93.16.81:8069',            scope:'ERP (tailnet)' },
  { ic:'☁️', nm:'Nextcloud',   url:'http://100.93.16.81:8080',            scope:'files (tailnet)' },
  { ic:'🖥', nm:'MeshCentral', url:'https://100.93.16.81:4433',           scope:'remote agents' },
  { ic:'🔱', nm:'Forgejo',     url:'https://git.atlascorporation.nl',     scope:'git (self-hosted)' },
];

// ── boot ───────────────────────────────────────────────────────────────────────
async function init() {
  if (atlas.platform !== 'darwin') document.getElementById('win-controls').style.display = 'flex';

  // restore chat from localStorage
  try {
    const saved = JSON.parse(localStorage.getItem('atlasos_chat') || 'null');
    if (saved?.messages) state.messages = saved.messages;
    if (saved?.selectedKey) state.selectedKey = saved.selectedKey;
  } catch {}

  buildWorkspace();
  renderMessages();
  await refreshModels();
  await loadNextcloudConfig();
  updateFooter();
  setInterval(updateFooter, 30000);

  // input handlers
  const ta = document.getElementById('chat-input');
  ta.addEventListener('input', () => { ta.style.height='auto'; ta.style.height=Math.min(ta.scrollHeight,160)+'px'; });
  ta.addEventListener('keydown', e => { if (e.key==='Enter' && !e.shiftKey) { e.preventDefault(); sendChat(); } });

  // tray / menu → tab activation
  atlas.on('activate-tab', id => activateTab(id));
  atlas.on('reload-active', () => { if (state.tab==='dashboard') loadDashboard(); });

  // live service status from main
  atlas.on('services-changed', svcs => applyServices(svcs));
}

// ── tabs ───────────────────────────────────────────────────────────────────────
function activateTab(id) {
  if (!['chat','dashboard','files','workspace'].includes(id)) return;
  state.tab = id;
  document.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', t.dataset.tab===id));
  document.querySelectorAll('.pane').forEach(p => p.classList.toggle('active', p.id===`pane-${id}`));
  if (id==='dashboard' && !state.dashLoaded) loadDashboard();
  if (id==='files') loadNextcloudConfig();
  if (id==='chat') document.getElementById('chat-input')?.focus();
}

// ── models ─────────────────────────────────────────────────────────────────────
async function refreshModels() {
  const sel = document.getElementById('model-select');
  sel.innerHTML = '<option>loading…</option>';
  let res;
  try { res = await atlas.invoke('list-models'); } catch { res = { models: [] }; }
  state.models = res.models || [];

  if (!state.models.length) {
    sel.innerHTML = '<option value="">no local models (start ollama / :8888)</option>';
    return;
  }
  // Order: local-first. Router locals, ollama, then cloud router aliases last.
  const rank = m => m.backend==='router' && m.local ? 0 : m.backend==='ollama' ? 1 : 2;
  state.models.sort((a,b) => rank(a)-rank(b));

  sel.innerHTML = '';
  state.models.forEach(m => {
    const key = `${m.backend}::${m.id}`;
    const tag = m.local ? '€0 local' : 'cloud';
    const o = document.createElement('option');
    o.value = key;
    o.textContent = `${m.label}  ·  ${tag}`;
    sel.appendChild(o);
  });
  // default selection: prefer deepseek-r1:14b (ollama), else first local, else saved
  let want = state.selectedKey;
  if (!want || !state.models.find(m => `${m.backend}::${m.id}`===want)) {
    const ds = state.models.find(m => m.backend==='ollama' && /deepseek-r1:14b/i.test(m.id));
    const firstLocal = state.models.find(m => m.local);
    want = ds ? `ollama::${ds.id}` : (firstLocal ? `${firstLocal.backend}::${firstLocal.id}` : `${state.models[0].backend}::${state.models[0].id}`);
  }
  state.selectedKey = want;
  sel.value = want;
  sel.onchange = () => { state.selectedKey = sel.value; persist(); };
}

function selectedModel() {
  const m = state.models.find(x => `${x.backend}::${x.id}`===state.selectedKey);
  return m || (state.models[0] || null);
}

// ── chat ───────────────────────────────────────────────────────────────────────
function renderMessages() {
  const c = document.getElementById('chat-msgs');
  c.innerHTML = '';
  if (!state.messages.length) {
    const w = document.createElement('div');
    w.className = 'chat-welcome';
    w.innerHTML = `<h2>One mind. Local first.</h2>
      <p>Every prompt is routed to your local models first (ollama + :8888 router) — €0. Cloud is only used if you pick a cloud alias from the dropdown.</p>`;
    c.appendChild(w);
    return;
  }
  state.messages.forEach(m => c.appendChild(renderMsg(m)));
  c.scrollTop = c.scrollHeight;
}

function renderMsg(m) {
  const wrap = document.createElement('div');
  wrap.className = `msg ${m.role}`;
  const av = document.createElement('div');
  av.className = 'avatar';
  av.textContent = m.role==='user' ? 'C' : 'A';
  const col = document.createElement('div');
  const b = document.createElement('div');
  b.className = 'bubble';
  b.innerHTML = fmt(m.content);
  col.appendChild(b);
  if (m.role==='atlas' && m.meta) {
    const meta = document.createElement('div');
    meta.className = 'msg-meta';
    const localBadge = m.meta.local
      ? `<span class="mbadge local">${escapeHtml(m.meta.model||'local')}</span><span class="free-tag">€0</span>`
      : `<span class="mbadge cloud">${escapeHtml(m.meta.model||'cloud')}</span><span>cloud</span>`;
    meta.innerHTML = `${localBadge}${m.meta.elapsed_s?` · ${m.meta.elapsed_s}s`:''}`;
    col.appendChild(meta);
  }
  wrap.appendChild(av); wrap.appendChild(col);
  return wrap;
}

function fmt(text) {
  return escapeHtml(text)
    .replace(/```([\s\S]*?)```/g, (_,code)=>`<pre><code>${code.trim()}</code></pre>`)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\n/g, '<br>');
}
function escapeHtml(t) {
  const map={'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'};
  return String(t).replace(/[&<>"']/g, c=>map[c]);
}

async function sendChat() {
  const ta = document.getElementById('chat-input');
  const text = ta.value.trim();
  if (!text || state.busy) return;
  const model = selectedModel();
  if (!model) { alert('No model available. Start ollama (:11434) or the router (:8888).'); return; }

  state.busy = true;
  document.getElementById('send-btn').disabled = true;

  state.messages.push({ role:'user', content:text });
  const c = document.getElementById('chat-msgs');
  if (state.messages.length===1) c.innerHTML='';
  c.appendChild(renderMsg({ role:'user', content:text }));
  ta.value=''; ta.style.height='auto';

  // typing indicator
  const typing = document.createElement('div');
  typing.className='msg atlas'; typing.id='typing';
  typing.innerHTML = `<div class="avatar">A</div><div><div class="bubble"><div class="typing"><span></span><span></span><span></span></div></div></div>`;
  c.appendChild(typing); c.scrollTop=c.scrollHeight;

  // build message history for context (last 12 turns)
  const history = state.messages.slice(-12).map(m => ({
    role: m.role==='atlas' ? 'assistant' : 'user',
    content: m.content,
  }));

  let res;
  try {
    res = await atlas.invoke('chat', { backend: model.backend, model: model.id, messages: history });
  } catch (e) { res = { ok:false, error:e.message }; }

  document.getElementById('typing')?.remove();

  if (res?.ok) {
    state.messages.push({ role:'atlas', content:res.reply || '(empty reply)', meta:{ model:res.model, local:res.local, elapsed_s:res.elapsed_s } });
  } else {
    state.messages.push({ role:'atlas', content:'⚠ '+(res?.error || 'request failed'), meta:{ model:'error', local:false } });
  }
  c.appendChild(renderMsg(state.messages[state.messages.length-1]));
  c.scrollTop=c.scrollHeight;
  persist();

  state.busy=false;
  document.getElementById('send-btn').disabled=false;
  ta.focus();
}

function clearChat() {
  if (state.messages.length && !confirm('Clear conversation?')) return;
  state.messages=[];
  renderMessages();
  persist();
}

function persist() {
  try { localStorage.setItem('atlasos_chat', JSON.stringify({ messages: state.messages.slice(-60), selectedKey: state.selectedKey })); } catch {}
}

// ── push context to VPS ──────────────────────────────────────────────────────────
async function pushContext() {
  if (!state.messages.length) { alert('Nothing to push — the conversation is empty.'); return; }
  const btn = document.getElementById('push-ctx-btn');
  const orig = btn.textContent;
  btn.disabled = true; btn.textContent = 'pushing…';

  // serialise conversation + a timestamp as the value (a JSON string)
  const transcript = state.messages.map(m => `${m.role==='user'?'Chaib':'Atlas'}: ${m.content}`).join('\n\n');
  const key = `atlasos_chat_${new Date().toISOString().slice(0,19).replace(/[:T]/g,'')}`;
  const value = JSON.stringify({ saved_at: new Date().toISOString(), turns: state.messages.length, transcript });

  let res;
  try { res = await atlas.invoke('push-context', { key, value }); } catch (e) { res={ok:false,error:e.message}; }

  btn.disabled=false; btn.textContent=orig;
  if (res?.ok) {
    btn.textContent = `✓ saved (${res.total_entries})`;
    setTimeout(()=>{ btn.textContent=orig; }, 2600);
  } else {
    alert('Push failed: ' + (res?.error || 'unknown error'));
  }
}

// ── dashboard ─────────────────────────────────────────────────────────────────────
async function loadDashboard() {
  state.dashLoaded = true;
  const tiles = document.getElementById('dash-tiles');
  const agents = document.getElementById('dash-agents');
  const srcEl = document.getElementById('dash-src');
  tiles.innerHTML = '<div class="tile"><div class="k">loading…</div></div>';
  agents.innerHTML = '';

  // fleet.json — POS scoreboard + mesh
  let fleet=null, fleetSrc='';
  try { const r = await atlas.invoke('get-feed','fleet'); if (r.ok){ fleet=r.data; fleetSrc=r.source; } } catch {}

  // healthz.json — VPS host health
  let health=null;
  try { const r = await atlas.invoke('get-feed','healthz'); if (r.ok) health=r.data; } catch {}

  srcEl.textContent = fleet ? `source: ${fleetSrc} · ${fleet.timestamp_utc ? new Date(fleet.timestamp_utc).toLocaleString() : ''}` : 'feeds unreachable';

  // build tiles
  tiles.innerHTML='';
  const sb = fleet?.scoreboard;
  if (sb) {
    addTile(tiles, 'POS enrolled', `${sb.enrolled ?? '–'}<small>/${sb.total_pos ?? '–'}</small>`, `${sb.remaining ?? '?'} remaining`, sb.enrolled>0?'ok':'warn');
  }
  if (fleet?.web) {
    addTile(tiles, 'MeshCentral', fleet.web.ok ? 'UP' : 'DOWN', `HTTP ${fleet.web.status ?? '–'}`, fleet.web.ok?'ok':'err');
  }
  if (fleet?.tls?.days_until_expiry != null) {
    const d = fleet.tls.days_until_expiry;
    addTile(tiles, 'Mesh TLS', `${d}<small>d</small>`, 'until cert expiry', d>14?'ok':'warn');
  }
  if (health) {
    if (health.disk_root_free_gb != null) addTile(tiles,'VPS disk free',`${Math.round(health.disk_root_free_gb)}<small>GB</small>`,'root volume', health.disk_root_free_gb>5?'ok':'warn');
    if (health.mem_avail_mb != null && health.mem_total_mb) {
      const pct = Math.round(100*health.mem_avail_mb/health.mem_total_mb);
      addTile(tiles,'VPS mem free',`${pct}<small>%</small>`,`${Math.round(health.mem_avail_mb)} / ${Math.round(health.mem_total_mb)} MB`, pct>15?'ok':'warn');
    }
    if (health.uptime_s != null) addTile(tiles,'VPS uptime',`${Math.floor(health.uptime_s/86400)}<small>d</small>`,'since last boot','ok');
  }
  if (!tiles.children.length) tiles.innerHTML = '<div class="tile err"><div class="k">feeds</div><div class="sub">No feed data. Check VPS HTTP (403) and SSH to atlas-01.</div></div>';

  // services row (from live checker)
  try { applyServices(await atlas.invoke('get-services')); } catch {}

  // agents list
  agents.innerHTML='';
  (sb?.agents || []).forEach(a => {
    const row = document.createElement('div');
    row.className='agent-row';
    const up = a.mesh_enrolled;
    row.innerHTML = `<span class="dot ${up?'up':'idle'}"></span>
      <span class="nm">${escapeHtml(a.name||'?')}</span>
      <span class="grp">${escapeHtml(a.mesh_group||a.group||'')}</span>
      <span class="tag">${a.mesh_enrolled?'enrolled':'pending'}${a.skip_autopilot?' · skip':''}</span>`;
    agents.appendChild(row);
  });
  if (!agents.children.length) agents.innerHTML='<div class="agent-row"><span class="grp">No agent scoreboard in feed.</span></div>';
}

function addTile(parent, k, v, sub, cls) {
  const t = document.createElement('div');
  t.className = `tile ${cls||''}`;
  t.innerHTML = `<div class="k">${escapeHtml(k)}</div><div class="v">${v}</div><div class="sub">${escapeHtml(sub||'')}</div>`;
  parent.appendChild(t);
}

function applyServices(svcs) {
  // footer pills
  const map = { router:'fp-router', ollama:'fp-ollama', 'vps-feed':'fp-vps', odoo:'fp-odoo' };
  const labels = { 'fp-router':'Router', 'fp-ollama':'Ollama', 'fp-vps':'VPS', 'fp-odoo':'Odoo' };
  Object.entries(map).forEach(([sid, eid]) => {
    const el = document.getElementById(eid); if (!el) return;
    const up = svcs?.[sid]?.status==='up';
    el.className = `fp ${up?'ok':(svcs?.[sid]?.status==='checking'?'':'warn')}`;
    el.textContent = `${labels[eid]} ${up?'✓':'✗'}`;
  });
  // dashboard services section
  const ds = document.getElementById('dash-services');
  if (ds && svcs) {
    ds.innerHTML='';
    [['router','LLM Router :8888'],['ollama','Ollama :11434'],['vps-feed','VPS feed'],['odoo','Odoo :8069'],['mesh','MeshCentral']].forEach(([sid,label])=>{
      const s = svcs[sid]; if (!s) return;
      const up = s.status==='up';
      const pill = document.createElement('span');
      pill.className='svc-pill';
      pill.innerHTML = `<span class="dot ${up?'up':'down'}"></span>${escapeHtml(label)}${s.latency_ms!=null?` <span style="color:var(--dim);font-family:var(--mono)">${s.latency_ms}ms</span>`:''}`;
      ds.appendChild(pill);
    });
  }
}

// ── files / nextcloud ────────────────────────────────────────────────────────────
async function loadNextcloudConfig() {
  let cfg;
  try { cfg = await atlas.invoke('get-config'); } catch { cfg = { nextcloud:{ configured:false } }; }
  state.ncConfig = cfg.nextcloud;
  const st = document.getElementById('nc-status');
  const cfgPath = document.getElementById('cfg-path');
  const upBtn = document.getElementById('upload-btn');
  if (cfg.nextcloud.configured) {
    st.className='nc-status ok';
    st.textContent = `✓ Nextcloud configured · ${cfg.nextcloud.base_url} (user: ${cfg.nextcloud.username}) → /${cfg.nextcloud.upload_dir}`;
  } else {
    st.className='nc-status no';
    st.textContent = 'configure Nextcloud creds in atlas-os.config.json';
    upBtn.disabled = true;
  }
  cfgPath.textContent = 'config: ' + (cfg.nextcloud.config_path || '');
}

async function pickFile() {
  let res;
  try { res = await atlas.invoke('pick-file'); } catch { res={ok:false}; }
  if (!res?.ok) return;
  state.pickedFile = res;
  document.getElementById('picked-wrap').innerHTML =
    `<div class="picked"><span style="font-size:18px">📄</span><span class="nm">${escapeHtml(res.name)}</span><span class="sz">${fmtBytes(res.size)}</span></div>`;
  document.getElementById('drop-text').textContent = 'Click to choose a different file';
  const upBtn = document.getElementById('upload-btn');
  upBtn.disabled = !(state.ncConfig?.configured);
  if (!state.ncConfig?.configured) {
    document.getElementById('upload-log').textContent = 'File selected, but Nextcloud is not configured. Fill creds in atlas-os.config.json to enable upload.';
  }
}

async function uploadFile() {
  if (!state.pickedFile) { alert('Pick a file first.'); return; }
  if (!state.ncConfig?.configured) { alert('Nextcloud not configured.'); return; }
  const log = document.getElementById('upload-log');
  const btn = document.getElementById('upload-btn');
  btn.disabled=true; log.textContent = `Uploading ${state.pickedFile.name} → Nextcloud…`;
  let res;
  try { res = await atlas.invoke('nextcloud-upload', { filePath: state.pickedFile.path }); } catch(e){ res={ok:false,error:e.message}; }
  btn.disabled=false;
  if (res?.ok) {
    log.textContent = `✓ Uploaded (HTTP ${res.status})\n  remote: /${res.remote}\n  ${fmtBytes(res.bytes)}`;
  } else {
    log.textContent = `✗ Upload failed: ${res?.error || 'unknown'}` + (res?.body?`\n  ${res.body}`:'');
  }
}

function fmtBytes(n) {
  if (n==null) return '';
  if (n<1024) return n+' B';
  if (n<1048576) return (n/1024).toFixed(1)+' KB';
  return (n/1048576).toFixed(1)+' MB';
}

// ── workspace ────────────────────────────────────────────────────────────────────
function buildWorkspace() {
  const g = document.getElementById('ws-grid');
  g.innerHTML='';
  WORKSPACE.forEach(w => {
    const t = document.createElement('div');
    t.className='ws-tile';
    t.innerHTML = `<div class="ic">${w.ic}</div><div class="nm">${escapeHtml(w.nm)}</div><div class="url">${escapeHtml(w.url)}</div><div class="scope">${escapeHtml(w.scope)}</div>`;
    t.onclick = () => atlas.invoke('open-external', w.url);
    g.appendChild(t);
  });
}

// ── footer ───────────────────────────────────────────────────────────────────────
async function updateFooter() {
  try { applyServices(await atlas.invoke('get-services')); } catch {}
  document.getElementById('footer-right').textContent = new Date().toLocaleTimeString();
}

init();
