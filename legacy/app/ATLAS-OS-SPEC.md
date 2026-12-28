# Atlas OS — Complete Build Spec for Claude Code
## v2 2026-06-08 · 11 surfaces · Electron + Web

---

## 1. ARCHITECTURE

```
OPERATOR PC                              VPS (atlas-01, 100.93.16.81)
┌─────────────────────┐                  ┌──────────────────────────────┐
│ Atlas OS (Electron) │                  │ Caddy :80 (basic_auth)        │
│  ├─ Quick panels    │──fetch feeds────→│  ├─ /portal.html  (hub)       │
│  ├─ Portal webviews │──embedded auth──→│  ├─ /fleet.html               │
│  ├─ Admin webviews  │──tailnet ports──→│  ├─ /pos.html                 │
│  ├─ Chat panel      │──SSE :7706 ─────→│  ├─ /money.html               │
│  └─ System Tray     │                  │  ├─ /command-missions-board   │
│                     │                  │  ├─ /clients.html             │
│  Atlas OS (Web)     │                  │  ├─ /os/*  (web Atlas OS)     │
│  http://100.93.16.81│                  │  └─ /feeds/* (JSON data)      │
│  /os/               │                  │                              │
└─────────────────────┘                  │ Docker services:              │
                                         │  :8069 Odoo 19                │
                                         │  :4433 MeshCentral            │
                                         │  :8089 Vaultwarden            │
                                         └──────────────────────────────┘
```

**One heap principle**: All dashboards, data feeds, APIs, and services live on VPS. Atlas OS (Electron or Web) is a thin client that connects to the VPS. Nothing operational runs locally except Ollama for AI.

---

## 2. NAV STRUCTURE (nav.json — 11 surfaces, 3 groups)

```json
[
  {
    "group": "Quick",
    "icon": "⚡",
    "surfaces": [
      { "id": "today",  "label": "Today",   "icon": "🎯", "file": "panels/today.html", "scope": "local-pref" },
      { "id": "infra",  "label": "Infra",    "icon": "📡", "file": "panels/infra.html", "scope": "local-pref" }
    ]
  },
  {
    "group": "Portal",
    "icon": "🏠",
    "surfaces": [
      { "id": "hub",     "label": "Hub",      "icon": "🏠", "vps": "http://100.93.16.81/portal.html",                  "scope": "vps-only" },
      { "id": "fleet",   "label": "Fleet",    "icon": "🚀", "vps": "http://100.93.16.81/fleet.html",                  "scope": "vps-only" },
      { "id": "pos",     "label": "POS",      "icon": "📟", "vps": "http://100.93.16.81/pos.html",                    "scope": "vps-only" },
      { "id": "money",   "label": "Money",    "icon": "💰", "vps": "http://100.93.16.81/money.html",                  "scope": "vps-only" },
      { "id": "missions","label": "Missions", "icon": "📋", "vps": "http://100.93.16.81/command-missions-board.html",  "scope": "vps-only" },
      { "id": "clients", "label": "Clients",  "icon": "👥", "vps": "http://100.93.16.81/clients.html",                "scope": "vps-only" }
    ]
  },
  {
    "group": "Admin",
    "icon": "🛠",
    "surfaces": [
      { "id": "odoo",  "label": "Odoo",       "icon": "🏢", "vps": "http://100.93.16.81:8069", "scope": "vps-only" },
      { "id": "mesh",  "label": "MeshCentral", "icon": "🖥", "vps": "http://100.93.16.81:4433", "scope": "vps-only" },
      { "id": "vault", "label": "Vault",       "icon": "🔐", "vps": "http://100.93.16.81:8089", "scope": "vps-only" }
    ]
  }
]
```

**Key**: Portal dashboards use embedded basic auth (``) to bypass login prompts. Admin services use direct tailnet ports.

---

## 3. CRITICAL PATHS & URLS

| What | URL | Auth |
|------|-----|------|
| VPS basic auth | user `atlas` password `<in vault>` | bcrypt in Caddy |
| Portal dashboards | `http://100.93.16.81/portal.html` etc | basic_auth (same creds) |
| Odoo 19 | `http://100.93.16.81:8069` | Odoo login |
| MeshCentral | `http://100.93.16.81:4433` | MeshCentral login |
| Vaultwarden | `http://100.93.16.81:8089` | master password |
| Web Atlas OS | `http://100.93.16.81/os/` | basic_auth |
| Ollama (VPS) | `http://100.93.16.81:11434` | none |
| Ollama (PC) | `http://localhost:11434` | none |
| atlas_data.json feed | `http://100.93.16.81/feeds/atlas_data.json` | basic_auth |
| Academy lead relay | VPS :7793 (internal) | none |
| Woo-Odoo relay | VPS :7795 (internal) | none |

---

## 4. FILES — LOCAL (PC)

```
C:\Users\Gebruiker\atlas-electron\
├── main.js                    # Electron main process — window, tray, IPC, shortcuts
├── package.json               # name:"atlas-os", electron + electron-builder
├── atlas-os-start.vbs         # Startup VBS → boots silently with Windows
│
├── lib\
│   ├── resolver.js            # Reads nav.json, creates endpoints (file:// vs vps URLs)
│   └── service-checker.js     # Pings 8 services every 30s, reports to renderer
│
├── renderer\
│   ├── index.html             # Main shell — header, sidebar, webview content, palette, footer
│   ├── nav.json               # ★ 11 surfaces, 3 groups — THE single source of truth
│   ├── chat.js                # Chat panel — SSE to orchestrator :7706, DeepSeek fallback
│   ├── chat.css               # Chat panel styling
│   │
│   ├── panels\
│   │   ├── today.html         # Native brief panel (fetches atlas_data.json)
│   │   └── infra.html         # Native service health grid (pings 9 services)
│   │
│   └── assets\                # Icons (icon.png, tray.png, icon.ico, icon.icns)
│
└── atlas-os-web\
    ├── index.html             # VPS web version (iframes, same nav, browser-compatible)
    └── atlas-os.config.js     # Web config (endpoints)
```

---

## 5. FILES — VPS (atlas-01)

```
/etc/caddy/Caddyfile           # Caddy config — basic_auth, nip.io, reverse proxies
/opt/atlas/atlas-os/
├── index.html                 # Web Atlas OS (deployed from atlas-os-web/)
├── atlas-os.config.js         # Web config
├── panels/
│   ├── today.html             # Native brief panel
│   └── infra.html             # Native service health grid
│
/opt/atlas/dashboard/          # Portal dashboards (53 HTML pages)
├── portal.html                # "Atlas → Command Center" — main hub
├── fleet.html                 # POS venue health
├── pos.html                   # POS ops console
├── money.html                 # Finance recon
├── command-missions-board.html # Mission tracker
├── clients.html               # Client management
├── connectivity.html          # Network status
├── pos-pipeline.html          # POS enrollment pipeline
└── ... (40+ more)
```

---

## 6. CHAT PANEL ARCHITECTURE

```
chat.js
  │
  ├─ resolveBase() → tries local orchestrator :7706, falls back to VPS
  │
  ├─ sendMessage(msg)
  │    ├─ SSE to BASE/sse/chat?q=...&session_id=...
  │    │    ├─ 'route' event → thinking strip step
  │    │    ├─ 'tool' event → thinking strip step
  │    │    ├─ 'token' event → stream response into bubble
  │    │    └─ 'done' event → finalize, show model badge
  │    │
  │    └─ SSE error fallbacks:
  │         ├─ POST /chat (to orchestrator)
  │         └─ POST http://localhost:11434/api/chat (direct DeepSeek 14B)
  │              message.content cleaned of <think> tags
  │
  ├─ Quick chips: Brief, Invoices, Fleet, VPS Health, CRM, Money
  └─ pollNudges() → fetches nudges from BASE/nudges
```

---

## 7. RESOLVER LOGIC (lib/resolver.js)

```
For each surface in nav.json:
  ┌─ s.file? → file://{base}/renderer/{s.file}, mode='local'
  ├─ s.scope='local-only'? → probe s.local, mode='local' or 'offline'
  ├─ s.scope='vps-only'? → use s.vps directly, mode='vps'  
  └─ s.scope='local-pref'? → probe s.local first, fallback to s.vps
```

Emits 'endpoints-changed' event → renderer updates sidebar dots and mode badges.

---

## 8. SERVICE CHECKER (lib/service-checker.js)

Pings 8 services via HTTP HEAD every 30s:
- `deepseek` → `http://localhost:11434/api/tags`
- `orchestr` → `http://localhost:7706/health`
- `vps-feed` → `http://100.93.16.81/feeds/atlas_data.json`
- `odoo` → `http://100.93.16.81:8069/web/health`
- `context` → `http://100.93.16.81/health`
- `mesh` → `http://100.93.16.81:4433/`
- `vaultwarden` → `http://100.93.16.81:8089/`
- `uptime` → `http://100.93.16.81:8091/`

Reports to renderer → updates footer status badges.

---

## 9. WEB VERSION (VPS /os/)

Identical nav structure. Uses iframes instead of Electron webviews. No IPC, no node integration. Pure browser JS. Sandboxed iframes. Caddy basic_auth handles auth for all same-origin iframes (Portal dashboards). Admin iframes load with their own login.

```
NAV embedded in page → onclick sets iframe.src → iframe loads target
```

Footer pings /feeds/atlas_data.json and Odoo /web/health every 60s.

---

## 10. STARTUP & ICONS

- **Boot**: `Atlas-OS.vbs` in `Start Menu\Programs\Startup` → launches `cmd /c npx electron .` silently
- **Desktop shortcut**: `Atlas OS.lnk` → wscript.exe launching atlas-os-start.vbs
- **System tray**: Atlas icon with menu (Open, all surfaces, Quit)
- **Archived old apps**: `C:\Users\Gebruiker\_archive\` (cockpit, chat-app, attention-scorer, build, etc.)

---

## 11. WHAT WAS REMOVED

| Removed | Reason |
|---------|--------|
| Nextcloud, Paperless, n8n, Stalwart from nav | Third-party, not systems we built |
| Docker Command UI from nav | atlasoperations.nl is the command center, not the Docker UI |
| Native panels: fleet.html, money.html, command.html, vault.html | Superseded by Portal dashboard versions |
| Modal picker, model selector from chat | Unified collective mind, no model picker |
| Open WebUI (Docker container + volume) | Replaced by chat panel with DeepSeek |
| atlas-cockpit, atlas-chat-app, atlas-build | Archived to `_archive/` |
| atlas-logs, atlas-tmp, .openwebui | Deleted |
| Old start menu shortcuts (Chat, Cockpit, HUD, Operations, Portal) | Removed |

---

## 12. NEXT STEPS / TODOS

- [ ] **Package Electron app** — run `npm run build:win` to produce installer
- [ ] **Atlas Operations surface** — add atlasoperations.nl to Portal group (if needed)
- [ ] **atlas-chat-app cleanup** — directory locked by process, archive on reboot
- [ ] **Root Python scripts** — ~100 regen_*.py/tmp_*.py in C:\Users\Gebruiker\ ready for archive
- [ ] **missions.json feed** — create on VPS if command-missions-board.html needs it
- [ ] **Web chat panel** — add simplified chat to VPS web version
- [ ] **Customer sites management** — add CMS panel for atlasacademy/atlasagency content editing
- [ ] **VPS Syncthing** — verify syncthing@atlas mirrors critical configs

---

## 13. BUILD COMMANDS

```bash
# Local development
cd C:\Users\Gebruiker\atlas-electron
npx electron .                    # Run Electron app

# Build Windows installer
npm run build:win                  # electron-builder → dist/

# Deploy web version to VPS
scp atlas-os-web/index.html atlas-01:/opt/atlas/atlas-os/index.html
scp renderer/panels/today.html atlas-01:/opt/atlas/atlas-os/panels/today.html
scp renderer/panels/infra.html atlas-01:/opt/atlas/atlas-os/panels/infra.html
scp atlas-os-web/atlas-os.config.js atlas-01:/opt/atlas/atlas-os/atlas-os.config.js
```
