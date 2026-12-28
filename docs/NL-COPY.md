<div align="center">

<img src="docs/atlasos-logo.svg" width="120" alt="AtlasOS logo">

# ⚡ AtlasOS

**Eén script. Een complete Atlas-werkplek.**

Van een verse Windows-pc naar een volledig ingeschreven Atlas-machine —
SSH-identiteit, Tailscale-netwerk, SSO-portals, mail, ontwikkel- en AI-tools,
hulp op afstand — geïnstalleerd, gecontroleerd en vanzelf bijgewerkt.
Geen handmatige installatie. Nooit.

[![lint](https://github.com/atlasshb/atlas-os/actions/workflows/lint.yml/badge.svg)](https://github.com/atlasshb/atlas-os/actions/workflows/lint.yml)
![license](https://img.shields.io/badge/license-MIT-blue.svg)
![platform](https://img.shields.io/badge/platform-Windows%2010%2B-lightgrey)
![powershell](https://img.shields.io/badge/PowerShell-5.1%20%7C%207-5391FE.svg)

```powershell
irm https://raw.githubusercontent.com/atlasshb/atlas-os/main/bootstrap.ps1 -OutFile bootstrap.ps1
powershell -ExecutionPolicy Bypass -File .\bootstrap.ps1 -UserEmail you@atlascorporation.org -EnrollToken <token-van-de-operator>
```

</div>

## Het tenant-model

Iedereen die het script draait wordt een erkende Atlas-**tenant**: een identiteit
in de Authentik-directory, een werkplek in het apparaatregister, een ingerichte
mailbox, toegang tot elk Atlas-portaal en hulp-op-afstand-tools — vanaf één
commando. Elk onderdeel is optioneel, zichtbaar en te verwijderen.

## Waarom

Een nieuwe werkplek opzetten is meestal een wiki-pagina en een middag werk.
AtlasOS maakt er **één commando** van: elke stap is zichtbaar in de console,
elke functie heeft een afmeldoptie, en daarna houdt de machine zichzelf
bijgewerkt.

## Wat je krijgt

| Stap | Wat er gebeurt | Afmelden |
|---|---|---|
| SSH | ed25519-sleutelpaar gegenereerd; **publieke** sleutel + vingerprint geregistreerd | altijd aan |
| Tailscale | geïnstalleerd als het ontbreekt, verbindt met het Atlas-netwerk; tailnet-IP + MAC-adres geregistreerd | interactieve login, geen geheime sleutel in de repo |
| Apps | Git, gh, VS Code, Thunderbird, 7-Zip, Chrome, Bitwarden, Nextcloud-client, Notepad++, **Super Productivity** | — |
| AI-werklijn | Paseo, Claude Code, Codex CLI | — |
| Extra ontwikkeltools (`-Workload dev`) | Node LTS, Python, uv, Docker Desktop, PowerToys, jq/bat/fd/fzf, DBeaver | — |
| Extra mediaprogramma's (`-Workload media`) | OBS, HandBrake, GIMP, Krita, Audacity, Kdenlive, ImageMagick | — |
| Hulp op afstand | zelf gehoste MeshCentral-agent + RustDesk; DWService-cloudagent als onafhankelijke reserve | `-NoRemoteAssist` |
| Mail | Thunderbird-profiel voorgeconfigureerd (IMAP/SMTP, wachtwoord bij eerste gebruik) | `-NoMail` |
| SSO | snelkoppelingen op het bureaublad naar de Authentik-portals | — |
| Statistieken | optionele productiestatistieken naar de Atlas Hub (zelf te verwijderen, één commando) | `-NoStats` |
| Zelfbijwerking | dagelijkse `AtlasUpdater`-taak: app-updates, Tailscale in stand houden, tools verversen vanuit deze repo | — |
| Inschrijving | samenvatting naar het register gestuurd zodat de operator je accounts kan aanmaken | — |

## Privacy

Het script verstuurt **alleen** de feiten die in de inschrijf-samenvatting
staan: e-mailadres, hostname, OS-versie, SSH-publieke sleutel + vingerprint,
MAC-adres, Tailscale-IP, lijst van geïnstalleerde apps. Het leest nooit
bestanden, toetsaanslagen of browserinhoud. De statistiekfunctie telt
samengevat CLI-gebruik per agent (`{email, host, ts, counts}`) en niets anders
— op elk moment te verwijderen met
`Unregister-ScheduledTask -TaskName AtlasHeartbeat`. Geheime sleutels
(inschrijftoken, Tailscale-authkey) worden privé bezorgd en staan nooit in
deze repo.

## De serverside

[`server/enroll.php`](server/enroll.php) controleert een gedeeld token en voegt
het apparaatrecord toe aan het register van de operator plus een
publieke-sleutelopslag per gebruiker. Daaruit volgt de inrichting:
SSH `authorized_keys`, tailnet-labels, Authentik-accounts, mailboxes,
GitHub-uitnodigingen. Draait op elke PHP-host; bewaar het tokenbestand buiten
de webroot.

## Checklist voor de operator na een nieuwe inschrijving

1. Zoek het nieuwe apparaat op in `enroll-registry.json` (vingerprint + tailscale-IP).
2. Voeg de publieke sleutel toe aan `/etc/ssh/intern-keys/<gebruiker>` (of authorized_keys).
3. Controleer of het apparaat in het Tailscale-beheerpaneel staat; geef het een label.
4. Maak het Authentik-account aan en koppel de apps; bezorg de inloggegevens privé.
5. Richt de mailbox in; stuur de GitHub-uitnodiging.
6. Vraag de medewerker om de gereedheidscontrole te draaien en te rapporteren op hun onboarding-issue.

## Roadmap

[ROADMAP.md](ROADMAP.md) — v0.6 Zero-touch (macOS, automatische SSO, Kimai-koppeling) ·
v0.7 Fleet (inventaris-API, reparatie op afstand) · v1.0 GA (ondertekend,
offline, meertalig). Alles staat als issue gekoppeld aan echte mijlpalen.

## Documentatie

- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — hoe de onderdelen samenhangen
- [`docs/COMPARISON.md`](docs/COMPARISON.md) — AtlasOS vs. de markt (Ninite, Boxstarter, Ansible, MDM, Fleet)
- [`docs/HISTORY.md`](docs/HISTORY.md) — van de specificatie van 2026-06 naar de openbare bootstrap
- [`CHANGELOG.md`](CHANGELOG.md) — wat er per versie veranderde
- [`CONTRIBUTING.md`](CONTRIBUTING.md) — huisregels voor PR's
- [`SECURITY.md`](SECURITY.md) — hoe je een beveiligingsprobleem meldt

## Legacy

[`legacy/app/`](legacy/app/) bevat de eerdere AtlasOS Electron/Web-dashboard
prototype (11-surface-specificatie + build-tooling). De werkplek-bootstrap
hierboven is het hoofdproduct.
