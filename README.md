# AtlasOS

Open-source workstation bootstrap for the Atlas workspace: one script takes a
fresh Windows PC from zero to a fully enrolled Atlas workstation.

```powershell
irm https://raw.githubusercontent.com/atlasshb/atlas-os/main/bootstrap.ps1 -OutFile bootstrap.ps1
powershell -ExecutionPolicy Bypass -File .\bootstrap.ps1 -UserEmail you@atlascorporation.org -EnrollToken <token-from-operator>
```

(Alternative once DNS is fixed: `irm https://atlashub.nl/bootstrap.ps1 -OutFile bootstrap.ps1`.)

## What you get

| Step | What happens | Opt-out |
|---|---|---|
| SSH | ed25519 keypair generated; **public** key + fingerprint registered | always on |
| Tailscale | installed if missing, joins the Atlas tailnet; tailnet IP + MAC registered | interactive login, no secret in repo |
| Apps | base: Git, gh, VS Code, Thunderbird, 7-Zip, Chrome, Bitwarden, Nextcloud client, Notepad++, **Super Productivity** + **AI workline: Paseo, Claude Code, Codex** — `-Workload dev` adds Node, Python, uv, Docker Desktop, PowerToys, jq/bat/fd/fzf, DBeaver — `-Workload media` adds OBS, HandBrake, GIMP, Krita, Audacity, Kdenlive, ImageMagick | — |
| Auto-update | `AtlasUpdater` daily task: winget-upgrades the installed set, keeps Tailscale connected to home, refreshes tooling from this repo — **zero manual updates** | — |
| Remote assist | self-hosted MeshCentral agent + RustDesk (UAC prompt); DWService cloud agent kept as vendor-independent fallback | `-NoRemoteAssist` |
| Mail | Thunderbird profile preconfigured (IMAP/SMTP, password on first run) | `-NoMail` |
| SSO | desktop shortcuts to Authentik portals (login / workspace / docs / code) | — |
| Statistics | opt-in productivity statistics to the Atlas Hub (you control it, one command removes it) | `-NoStats` |
| Registry | enrollment summary POSTed to `enroll.php` so the operator can provision your accounts | — |

## Privacy

The script sends **only** the facts printed in the enrollment summary: email,
hostname, OS version, SSH public key + fingerprint, MAC address, Tailscale IP,
installed app list. It never reads files, prompts, browser content or
keystrokes. The statistics feature counts aggregate CLI usage per agent
(`{email, host, ts, counts}`) and nothing else — remove it any time with
`Unregister-ScheduledTask -TaskName AtlasHeartbeat`.

Secrets (enroll token, tailscale auth key) are delivered out-of-band by the
operator and are never stored in this repo.

## Server side

`server/enroll.php` validates a shared token and appends the device record to
a registry the operator uses to provision: SSH `authorized_keys` on the intern
host, tailnet ACLs, Authentik account + app assignments, mailbox creation,
GitHub org invites. Deploy it on any PHP host; point the token file somewhere
outside the webroot.

## Operator checklist after a new enrollment

1. Check `enroll-registry.json` for the new device (fingerprint + tailscale IP).
2. Add the pubkey to `/etc/ssh/intern-keys/<user>` (or authorized_keys).
3. Confirm the device appeared in Tailscale admin; tag it.
4. Create the Authentik account + assign apps; send credentials via the private handoff.
5. Provision the mailbox; GitHub invite.
6. Ask the employee to run the readiness check (sign-in task) and report on the onboarding issue.

## Legacy

`legacy/app/` holds the earlier AtlasOS Electron/Web dashboard prototype (11-surface spec + build tooling). The workstation bootstrap above is the primary product.
