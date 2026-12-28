# Roadmap

AtlasOS ships today as a one-command Windows workstation. The path to 1.0
makes it cross-platform, fleet-aware, and verifiable.

```mermaid
timeline
    title AtlasOS
    v0.5 : Self-updating workstation (now)
    v0.6 : Zero-touch — cross-platform + auto-SSO
    v0.7 : Fleet — inventory + remote repair
    v1.0 : GA — signed, offline, multilingual
```

## v0.6 — Zero-touch

| # | Milestone |
|---|---|
| 1 | macOS bootstrap (`bootstrap.sh`) with the same 9-step flow |
| 2 | Linux thin-client profile |
| 3 | Authentik OIDC device enrollment — auto-SSO, no shortcut hop |
| 4 | Kimai account provisioning hook (hours book themselves) |

## v0.7 — Fleet

| # | Milestone |
|---|---|
| 5 | Device inventory API: health, last-seen, app versions per machine |
| 6 | AtlasUpdater reports install state back to the registry |
| 7 | One-command remote repair (idempotent bootstrap re-run via MeshCentral) |
| 8 | In-repo configurable app sets (`apps.json`) — no code edit to change profiles |

## v1.0 — GA

| # | Milestone |
|---|---|
| 9 | Signed bootstrap + checksum release attestation |
| 10 | Offline / air-gapped install bundle |
| 11 | Full i18n (EN/NL) |
| 12 | SLA-grade docs + demo walkthrough |

Every item above is a tracked issue with its milestone on the board.
