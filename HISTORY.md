# AtlasOS — lineage

AtlasOS is a year of Atlas infrastructure research collapsed into one command.

## 2026-06 — the spec: Atlas OS as a thin client

`ATLAS-OS-SPEC.md` (now `legacy/app/`) defined Atlas OS as an Electron + Web
desktop: 11 surfaces in 3 groups (Quick, Portal, Admin) over a VPS
("one heap principle" — everything operational on the server, the client stays
thin). It shipped the design system that still is the Atlas identity:
starfield, nebula layers, glass panels, `--gold`, `--blue`, mono type.

## 2026-11 — the stack matures

The November rebuilds (OpenCode/atlas-brain harness rebuild, MeshCentral and
RustDesk on nebula, restic/rclone offsite, LiteLLM gateway on 4101) turned the
operator's PC into the de-facto Atlas home server: 100+ containers, tailnet,
self-hosted everything. The pieces existed — but no one-command way to hand
them to a new person.

## 2026-12 — the pivot: public bootstrap

The Nebula WhatsApp bot v2 work (hybrid brain, ticket store, enrollment
registry) exposed the onboarding gap: a new intern needed ~10 manual steps
across Authentik, Nextcloud, SSH keys, Tailscale, GitHub and mail. AtlasOS
v0.1 (28-12) made that one script; v0.5 made it self-updating, branded and
open. The Electron prototype stays in `legacy/app/` as the design reference.

## What carried over

| From | Into |
|---|---|
| Spec design tokens (colors, mono, starfield) | landing page, logo, social card |
| One-heap principle | enroll.php registry + asset host behind the tailnet |
| Self-hosted Mesh/Rust + DW fallback | step 5 of the bootstrap |
| Tailscale-first networking | step 3 + AtlasUpdater keepalive |
| The onboarding issue that started it (people-ops #13) | the tenant model |
