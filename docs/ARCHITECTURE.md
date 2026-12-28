# AtlasOS architecture

```
 employee PC                          Atlas side
 -------------------                  -------------------
 bootstrap.ps1                        atlashub.nl
   1. prereq check                     |-- bootstrap.ps1  (this repo, served statically)
   2. ssh-keygen ed25519               |-- enroll.php     (token-gated registry + pubkey store)
   3. tailscale up ---------------->   tailnet (100.64/10) --> operator sees device in admin
   4. winget apps (git/gh/code/tb)
   5. remote assist --------------->   internal asset host (tailnet-only)
   |                                    |-- atlas-enroll-full.ps1 (MeshCentral + RustDesk)
   |                                    |-- mesh/<group>.msh, pro/rustdesk.exe
   6. thunderbird seed ------------>   mail.atlasworkspace.nl (IMAP 993 / SMTP 465)
   7. SSO shortcuts ---------------->   auth/my/docs/code.atlascorporation.org (Authentik)
   8. heartbeat (opt-in) ---------->   atlashub.nl/heartbeat.php (aggregate counts)
   9. enroll POST ----------------->   enroll.php -> enroll-registry.json + pubkeys dir
```

Trust model:
- The repo contains **no secrets**. The enroll token and (optionally) a
  Tailscale auth key are delivered to the employee out-of-band.
- `enroll.php` is append-only, token-gated, and stores public data only.
- Remote-assist assets are fetched from inside the tailnet, after join, so
  internal endpoints are never reachable from the public internet.
- Statistics are opt-in, visible, documented, and trivially removable.

Operator provisioning after enrollment (see README checklist): SSH
authorized_keys, tailnet tagging, Authentik account + apps, mailbox, GitHub
invite. The registry record is the single source of truth for what was
installed and what the device identity is.
