<div align="center">

<img src="docs/atlasos-logo.svg" width="120" alt="AtlasOS logo">

# ⚡ AtlasOS

**One script. A complete Atlas workstation.**

From a fresh Windows PC to a fully enrolled Atlas machine — SSH identity,
Tailscale mesh, SSO portals, mail, dev and AI tooling, remote assistance —
installed, verified and self-updating. No manual setup. Ever.

[![lint](https://github.com/atlasshb/atlas-os/actions/workflows/lint.yml/badge.svg)](https://github.com/atlasshb/atlas-os/actions/workflows/lint.yml)
![license](https://img.shields.io/badge/license-MIT-blue.svg)
![platform](https://img.shields.io/badge/platform-Windows%2010%2B-lightgrey)
![powershell](https://img.shields.io/badge/PowerShell-5.1%20%7C%207-5391FE.svg)

```powershell
irm https://raw.githubusercontent.com/atlasshb/atlas-os/main/bootstrap.ps1 -OutFile bootstrap.ps1
powershell -ExecutionPolicy Bypass -File .\bootstrap.ps1 -UserEmail you@atlascorporation.org -EnrollToken <token-from-operator>
```

</div>

## The tenant model

Everyone who runs the bootstrap becomes a recognized Atlas **tenant**: an
identity in the Authentik directory, a workstation in the fleet registry, a
provisioned mailbox, thin-client access to every Atlas portal, and assistance
tooling — from one command. Every piece is optional, visible, and removable.

## Why

New workstation setup is usually a wiki page and an afternoon. AtlasOS makes it
**one command**: every step is visible in the console, every capability has an
opt-out, and the machine keeps itself current afterwards.

## What you get

| Step | What happens | Opt-out |
|---|---|---|
| SSH | ed25519 keypair generated; **public** key + fingerprint registered | always on |
| Tailscale | installed if missing, joins the Atlas mesh; tailnet IP + MAC registered | interactive login, no secret in repo |
| Apps | Git, gh, VS Code, Thunderbird, 7-Zip, Chrome, Bitwarden, Nextcloud client, Notepad++, **Super Productivity** | — |
| AI workline | Paseo, Claude Code, Codex CLI | — |
| Dev extras (`-Workload dev`) | Node LTS, Python, uv, Docker Desktop, PowerToys, jq/bat/fd/fzf, DBeaver | — |
| Media extras (`-Workload media`) | OBS, HandBrake, GIMP, Krita, Audacity, Kdenlive, ImageMagick | — |
| Remote assist | self-hosted MeshCentral agent + RustDesk; DWService cloud agent as independent fallback | `-NoRemoteAssist` |
| Mail | Thunderbird profile preconfigured (IMAP/SMTP, password on first run) | `-NoMail` |
| SSO | Desktop\Atlas shortcuts to the Authentik portals | — |
| Statistics | **off by default** — pass `-Stats` to enable productivity statistics to the Atlas Hub (yours to remove, one command) | enabled by `-Stats` |
| Self-update | `AtlasUpdater` daily task: app upgrades, Tailscale keepalive, tooling refresh from this repo | — |
| Enrollment | summary POSTed to the registry so the operator can provision your accounts | — |

## Privacy

The script sends **only** the facts printed in the enrollment summary: email,
hostname, OS version, SSH public key + fingerprint, MAC address, Tailscale IP,
installed app list. It never reads files, prompts, browser content or
keystrokes. The statistics feature counts aggregate CLI usage per agent
(`{email, host, ts, counts}`) and nothing else — remove it any time with
`Unregister-ScheduledTask -TaskName AtlasHeartbeat`. Secrets (enroll token,
Tailscale auth key) are delivered privately and never live in this repo.

## Server side

[`server/enroll.php`](server/enroll.php) validates a token and appends the
device record to an operator registry plus a per-user pubkey store, which
drives provisioning: SSH `authorized_keys`, tailnet tagging, Authentik accounts,
mailboxes, GitHub invites. Two token levels: the master token, or a
**per-tenant token** = `SHA256(master + lowercase email)` — derive it per
employee so one leaked token cannot register anyone else. Deploy on any PHP
host; keep the master token file outside the webroot.

## Operator checklist after a new enrollment

1. Check `enroll-registry.json` for the new device (fingerprint + tailscale IP).
2. Add the pubkey to `/etc/ssh/intern-keys/<user>` (or authorized_keys).
3. Confirm the device appeared in the Tailscale admin panel; tag it.
4. Create the Authentik account + assign apps; deliver credentials via private handoff.
5. Provision the mailbox; send the GitHub invite.
6. Ask the employee to run the readiness check and report on their onboarding issue.

## Roadmap

[ROADMAP.md](ROADMAP.md) — v0.6 Zero-touch (macOS, auto-SSO, Kimai hook) ·
v0.7 Fleet (inventory API, remote repair) · v1.0 GA (signed, offline, i18n).
All items are tracked issues against real milestones.

## Documentation

- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — how the pieces fit together
- [`docs/COMPARISON.md`](docs/COMPARISON.md) — AtlasOS vs the market (Ninite, Boxstarter, Ansible, MDM, Fleet)
- [`docs/HISTORY.md`](docs/HISTORY.md) — from the 2026-06 spec to the public bootstrap
- [`CHANGELOG.md`](CHANGELOG.md) — what changed per version
- [`CONTRIBUTING.md`](CONTRIBUTING.md) — house rules for PRs
- [`SECURITY.md`](SECURITY.md) — how to report a security concern

## Legacy

[`legacy/app/`](legacy/app/) holds the earlier AtlasOS Electron/Web dashboard
prototype (11-surface spec + build tooling). The workstation bootstrap above is
the primary product.
