# AtlasOS in the market

## Who solves "new workstation, fast" today

| Tool | Model | Where it wins | Where AtlasOS differs |
|---|---|---|---|
| **Ninite** | one-click installer bundle | dead-simple consumer app installs | no identity, no mesh, no registry, no self-update, closed |
| **Boxstarter / winget scripts** | scriptable Chocolatey/winget | familiar, huge package reach | single-purpose installers; no enrollment, no tenant, no fleet view |
| **Ansible / Salt** | admin-push config management | enterprise-grade at scale, agents everywhere | operator-driven, not employee-driven; heavy lift for a 5-seat org |
| **Intune / JumpCloud / Kandji** (MDM) | device management | compliance, policies, wipe | closed, per-seat cost, cloud-locked; employees can't read what it does |
| **FleetDM / osquery / Kolide** | fleet visibility | live device querying | observes only; provisions nothing |
| **Tailscale guides** | mesh networking | the mesh itself | stops at connectivity — no apps, mail, SSO or update story on top |

## The gap AtlasOS sits in

Small, distributed teams that want **employee-initiated provisioning**: the new
person runs one visible, readable script, becomes a tenant (identity + mailbox
+ portals + mesh + assistance tooling), and the machine keeps itself current
afterwards — without an MDM subscription or a hidden agent.

- **Use cases**: interns on day one (the original one — issue-driven), freelance
  seats, the operator's own machines, repair-from-scratch after a crash
- **Functional**: 9 steps, all opt-out-able, one enrollment POST, daily self-update
- **Design**: the Atlas OS desktop language — starfield, glass, gold — applied to
  docs and product alike; privacy-first copy the employee can actually audit
- **Technical**: PowerShell 5.1+ single file (no agent, no daemon beyond a daily
  task), PostgreSQL-free registry (append-only JSON + token gate), self-hosted
  MeshCentral/RustDesk with a vendor-cloud DWService fallback

Closest spiritual peers: **Boxstarter** (bootstrap UX) and **Tailscale's
device-posture story** (mesh trust) — neither covers both, and neither is
tenant-shaped. AtlasOS's bet: the AI workline (Paseo, Claude Code, Codex) as
first-class provisioning is something none of the above ship at all.
