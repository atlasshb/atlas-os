# AtlasOS architecture

```mermaid
flowchart LR
    subgraph PC[Employee PC]
        B[bootstrap.ps1] --> SSH[ssh-keygen ed25519]
        B --> TS[Tailscale join]
        B --> APPS[winget apps]
        B --> RA[MeshCentral + RustDesk]
        B --> TB[Thunderbird profile]
        B --> SSO[SSO shortcuts]
        B --> ST[statistics - opt-in]
        B --> UP[AtlasUpdater daily]
    end
    SSH -- "pubkey + fingerprint" --> REG[enroll.php registry]
    TS -- "IP + MAC" --> TAIL[tailnet]
    RA -. "after join, tailnet-only" .-> ASSETS[internal asset host]
    TB --> MAIL[mail.atlascorporation.org]
    SSO --> AUTH[Authentik portals]
    ST --> HUB[Atlas Hub - aggregate counts]
    UP --> REPO[this repo]
    REG --> OPS[operator provisioning<br/>ssh keys - tailnet tags - accounts - mailbox - invite]
```

Trust model:

- The repo contains **no secrets**. Enroll tokens and Tailscale auth keys are
  delivered out-of-band.
- `enroll.php` is token-gated, append-only, and stores public data only.
- Remote-assist assets are fetched from inside the tailnet, after join, so
  internal endpoints are never reachable from the public internet.
- Statistics are opt-in, visible, documented, and trivially removable.

Operator provisioning after enrollment (see the README checklist): SSH
authorized_keys, tailnet tagging, Authentik account + apps, mailbox, GitHub
invite. The registry record is the single source of truth for what was
installed and what the device identity is.
