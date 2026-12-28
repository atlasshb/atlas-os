# AtlasOS positioning

## Positioning statement

AtlasOS turns a fresh Windows PC into a complete, working Atlas workstation with one readable command: SSH identity, Tailscale mesh, SSO portals, mail, dev and AI tooling, remote assist, and a daily self-update task — installed, verified, and enrolled as a tenant in minutes instead of an afternoon. Every step prints to the console, every capability has an opt-out, and the registry holds only the facts shown in the enrollment summary. It is open source, self-hosted, and built for small distributed teams that want the new person to provision their own machine — not to receive one from an MDM subscription.

**One-liner:** *One command takes a blank PC to a fully enrolled workstation — visible, opt-out-able, and self-updating from day one.*

## Use cases

### 1. Intern on day one
The operator hands over an enroll token and one URL. The intern runs the bootstrap, watches nine steps complete, and reports on their onboarding issue with the readiness check — SSH key registered, mesh joined, portals bookmarked, mail configured, tools current. The operator's checklist (pubkey, Authentik account, mailbox, GitHub invite) starts from a registry entry instead of a wiki page.

### 2. Freelance seat
A contractor on their own hardware joins the project without handing the machine to IT. They read the script first, skip what they don't want (`-NoMail`, `-NoRemoteAssist`, `-NoStats`), and end up with exactly the project toolline — including the AI workline — enrolled under their own identity. When the engagement ends, every piece is one command to remove.

### 3. Crash repair
Disk died, Windows reinstalled: the same command rebuilds the workstation. Keys are re-enrolled, the mesh rejoins, apps and update tasks return in one pass — and from v0.7 the operator can trigger that same idempotent re-run remotely over MeshCentral. Recovery is a re-run, not a reconstruction.

## One-line competitor takes

- **Ninite** — installs consumer apps in one click; stops there. No identity, no mesh, no tenant, no self-update.
- **Boxstarter** — the closest bootstrap UX, but single-purpose: it installs software, it doesn't enroll a person.
- **Ansible** — excellent when an operator pushes config to many machines; overkill and backwards for a five-seat org where the employee runs it themselves.
- **Intune / JumpCloud** — compliance-grade device management at per-seat cost, cloud-locked, closed to the person whose machine it is.
- **FleetDM** — answers questions about a fleet; provisions nothing and onboards no one.

## Launch copy

### LinkedIn (NL)

Nieuwe collega, nieuwe PC, een middag configuratie — dat was de norm bij Atlas. Nu is het één commando.

AtlasOS is een open-source bootstrap die een kale Windows-installatie in enkele minuten omtovert tot een volwaardig werkstation: SSH-identiteit, Tailscale-mesh, SSO-portals, mail, dev- en AI-tooling, remote assist en een dagelijkse self-update. Elke stap print naar de console, elke functie heeft een opt-out, en het register bevat alleen de feiten uit het enrollment-samenvatting.

Gebouwd voor kleine, verspreide teams: de nieuwe medewerker voorziet het eigen apparaat, de operator levert alleen een token. Geen MDM-abonnement, geen verborgen agent.

Bootstrap + docs: https://github.com/atlasshb/atlas-os

### LinkedIn (EN)

New colleague, new PC, an afternoon of setup — that used to be the norm at Atlas. Now it's one command.

AtlasOS is an open-source bootstrap that turns a bare Windows install into a complete workstation in minutes: SSH identity, Tailscale mesh, SSO portals, mail, dev and AI tooling, remote assist, and a daily self-update task. Every step prints to the console, every capability has an opt-out, and the registry holds only the facts from the enrollment summary.

Built for small, distributed teams: the new person provisions their own machine, the operator hands over a token. No MDM subscription, no hidden agent.

Bootstrap + docs: https://github.com/atlasshb/atlas-os

### Tweet

One command, one blank Windows PC, one enrolled workstation — SSH, mesh, SSO, mail, dev + AI tooling, self-updating. Open source, every step visible, every piece opt-out. No MDM needed.
https://github.com/atlasshb/atlas-os
