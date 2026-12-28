# Changelog

## 0.6.2 — security hardening (from the security-agent audit)
- **C1 fixed**: remote downloads (enroll script, statistics) are now SHA256-pinned — a mismatch aborts before execution
- **H2 fixed**: `enroll.php` accepts the master token **or a per-tenant token** (`SHA256(master + lowercase email)`) — one leaked token can no longer register other tenants
- **M1 fixed**: statistics are now genuinely opt-in (default OFF, `-Stats` enables) — README promise and code agree
- Dogfood v2 on the operator PC: **DOGFOOD-PASS** — 9/10 steps OK (AI workline installed: claude-code 2.1.358 + codex 0.180.0; SSO 4/4; AtlasUpdater registered; disk preflight 15.7 GB at start; no UAC; -NoMail guard held). Only the enroll step failed (atlashub.nl DNS — known operator gate). Log kept in private ops.
- Remaining: H1 unpinned `main`-branch fetches for the bootstrap itself (pinning arrives with signed releases, see roadmap v1.0)

## 0.6 — brand + mail hardening
- AtlasOS logo (constellation-A), favicon, MARKET comparison doc, HISTORY lineage doc
- Mail step hardened (external review): never touches an existing Thunderbird
  profile (CreateNew file mode, no -Force), enrollment and mailbox address
  decoupled (`-MailboxAddress`), From-header uses the mailbox (was PC name),
  IMAP/SMTP host corrected to `mail.atlascorporation.org` (TLS-verified 993/465)

## 0.5 — brand + governance pass
- CI fixed (workflow inline-script parse bug) and green
- README hero, badges, mermaid-ready docs; SECURITY/CONTRIBUTING/CHANGELOG added
- Description updated (no "tracking" wording anywhere)

## 0.4 — external-review scrub
- Ops tooling moved to the private ops directory (RustDesk key, internal IPs, personal references out of the public repo)
- Mail host corrected to mail.atlasworkspace.nl
- "tracking" wording replaced with opt-in productivity statistics (`-NoStats`)
- Asset host no longer hardcoded; operator provides `-EnrollBase`

## 0.3 — self-updating + basics
- `AtlasUpdater` daily task: winget upgrades, Tailscale keepalive, tooling refresh
- Super Productivity added to the base set
- GitHub Actions parse-check workflow
- Legacy Electron prototype moved to `legacy/app/`

## 0.2 — access + profiles
- `-Workload base|dev|media`
- AI workline: Paseo, Claude Code, Codex CLI
- Basics: 7-Zip, Chrome, Bitwarden, Nextcloud client, Notepad++

## 0.1 — first bootstrap
- SSH identity, Tailscale join, core apps, remote assist, Thunderbird seed,
  SSO shortcuts, opt-in heartbeat, enrollment POST
