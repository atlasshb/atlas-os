# Security Review — atlasshb/atlas-os

**Scope:** `bootstrap.ps1`, `atlas-update.ps1`, `server/enroll.php`, `.github/workflows/lint.yml` (public repo; script runs on employee machines).
**Method:** read-only code audit. Scripts were not executed. Date: 2026-12-28.

## Summary

| Severity | Count |
|---|---|
| Critical | 1 |
| High | 2 |
| Medium | 5 |
| Low | 4 |

The design is good in several places (token comparison via `hash_equals`, token file outside the webroot, TLS 1.2 forced, console-visible steps, opt-outs for remote assist/mail/stats, existing Thunderbird profiles preserved, lint jobs only parse/lint). The dominant weakness is that **nothing downloaded is verified**: the bootstrap fetches and immediately executes PowerShell scripts and installers over HTTPS with no pinning, hash checks, or signatures, and the enrollment server lets any holder of one shared token rewrite any employee's record.

---

## Critical

### C1 — Unverified remote scripts are downloaded and executed on employee machines

`bootstrap.ps1` fetches PowerShell scripts from remote hosts and executes them at full trust:

- `$EnrollBase/atlas-enroll-full.ps1` (step 5) — executed with `-ExecutionPolicy Bypass`; it installs **MeshCentral + RustDesk with admin rights (UAC)**. `$EnrollBase` comes from an env var, is never validated for scheme (`http://` accepted), and the host is trusted purely on the operator's word.
- `$Hub/atlas-join.ps1` (step 8) — executed from the public internet host `atlashub.nl`; per the console message it then **prompts the employee for their Atlas Hub password**. A compromise of that host (or DNS) yields credential harvesting plus code execution, fleet-wide, on a default code path.
- Installers executed without verification: `https://pkgs.tailscale.com/stable/tailscale-setup-latest.exe` (unpinned "latest"), the Paseo GitHub release exe, npm global installs.

Any single compromised upstream host, hijacked DNS record, or TLS-breaking event becomes remote code execution — with admin — on every employee workstation running the default flow.

**Fix (concrete):**
1. Serve every bootstrap-fetched script from the tailnet-only host over HTTPS, and verify before executing: publish SHA256 digests in-repo (e.g. `server/hashes.json` delivered via the enroll response) and `Get-FileHash`-compare; abort on mismatch.
2. Better: move `atlas-enroll-full.ps1` and `atlas-join.ps1` **into this repo** so they are public, reviewable, and covered by the lint workflow; fetch from a **pinned release tag**, never `main`.
3. Validate `$EnrollBase`/`$Hub` start with `https://` (reject otherwise).
4. Replace `tailscale-setup-latest.exe` with a pinned version + published checksum.
5. Make remote assist and stats opt-in (see M1) rather than default-on.

---

## High

### H1 — Download integrity: no version pinning or checksum verification anywhere

The task explicitly flags this. Today:
- Bootstrap itself is delivered via `irm .../bootstrap.ps1` from **`main`** (README quickstart) — a force-push or maintainer account compromise is instant fleet compromise on next run.
- `atlas-update.ps1` is downloaded from **`main`** and copied to disk for daily execution (step 8b).
- Tailscale installer is a moving `latest` target; Paseo is version-pinned but checksum-less.
- The daily update job (in `atlas-update.ps1`, step 3) re-downloads `bootstrap.ps1` from `main` into `%LOCALAPPDATA%\Atlas\` with no verification and no execution gate.

**Fix:** publish tagged releases (e.g. `v0.22`) with a `SHA256SUMS` file; README quickstart downloads a pinned tag; `bootstrap.ps1` verifies each artifact against an in-repo digest manifest before `Start-Process`/invocation; `atlas-update.ps1` verifies `bootstrap-latest.ps1` against the manifest and does not leave unverified files in the task directory.

### H2 — enroll.php: shared token + no per-user authorization = identity/pubkey takeover

`server/enroll.php` authenticates *anyone holding the one shared token*, then keys the registry record on a **client-supplied email** with no server-side validation (the Atlas-domain regex exists only client-side in `bootstrap.ps1`). Any token holder can therefore POST `{email: "ceo@atlascorporation.org", pubkey: "<attacker key>", fingerprint: "..."}` and **silently replace another employee's registered SSH public key**, which the operator workflow then provisions into `authorized_keys`. Aggravating factors:
- The token is handed to every new employee out-of-band and never rotated → departing employees retain indefinite enrollment capability.
- `$safe = preg_replace('/[^a-z0-9@._-]/i','_', $email)` is collision-prone: `a!b@x` and `a_b@x` map to the same `.pub` filename, enabling cross-user pubkey overwrite in the pubkey store too.
- Overwrites are silent: `$reg[$rec['email']] = $rec` with no change history or operator approval for changed keys.

**Fix (concrete):**
1. Per-device tokens bound to an identity: token file contains `token → email` pairs; the endpoint derives the allowed email from the token and rejects mismatches.
2. Server-side validate `email` against the Atlas-domain allowlist; 403 on any other value.
3. Rate-limit/lock out repeated bad tokens (see M4) and log attempts.
4. Treat pubkey changes as sensitive: append previous record to a history file and require operator approval (or at least alert) when the fingerprint changes for a known email.
5. Make `.pub` filenames collision-proof: hash of the fingerprint, e.g. `hash('sha256', $rec['fingerprint']) . '.pub'`.
6. Rotate/revoke tokens per onboarding cohort; expire unused tokens.

---

## Medium

### M1 — "Statistics opt-in" promise is inverted in code

README and the in-script help say statistics are **opt-in**, but the implementation is default-on with `-NoStats` as the opt-out (step 8 runs unless the flag is passed). Employees who never read the README get a scheduled heartbeat and a password prompt from an out-of-repo script. This is a privacy-promise violation (see checklist below).

**Fix:** replace `-NoStats` with an explicit `-Stats` switch so nothing telemetry-shaped runs unless the employee asks for it; update README.

### M2 — Enroll token (and Tailscale authkey) exposed on command lines

`-EnrollToken` is a plain parameter and the README quickstart shows it inline; PowerShell's PSReadLine history (`%APPDATA%\...\ConsoleHost_history.txt`) and any process listing (`WMIC`, Task Manager, EDR) capture it. Step 3 likewise builds `tailscale.exe up --authkey="$TailscaleAuthKey"`, putting a reusable tailnet-joining secret into the process command line. A reused Tailscale authkey also lets rogue devices join the tailnet.

**Fix:** document/env-only usage (`$env:ATLAS_ENROLL_TOKEN`, `$env:ATLAS_TS_AUTHKEY`); for Tailscale pass the key via `--auth-key` from stdin or `TS_AUTHKEY` environment where supported; use **ephemeral, one-time, tagged** authkeys; add `Get-Credential`-style secure prompt fallback for the enroll token.

### M3 — AtlasUpdater scheduled task is a trivial persistence vector

Step 8b registers a daily 09:17 task running `powershell -ExecutionPolicy Bypass -WindowStyle Hidden -File "%LOCALAPPDATA%\Atlas\atlas-update.ps1"`. That file lives in a **user-writable** directory and is executed hidden, unlogged, with policy bypass — any userland malware (or curious user) can replace it and gain a durable daily execution primitive. The directory also accumulates `bootstrap-latest.ps1` fetched daily from `main` (unverified). Legitimate value aside, the pattern (hidden + Bypass + LOCALAPPDATA) is indistinguishable from malware to defenders.

**Fix:** keep the task script under a protected path (e.g. `%ProgramFiles%\Atlas\` with admin-gated ACLs, or `$env:ProgramData` with a hardened ACL) and have the task verify a SHA256 digest (from the pinned-release manifest) before executing; drop `-WindowStyle Hidden` in favor of a visible log; remove the unconditional daily `main` fetch or gate it behind verification.

### M4 — enroll.php abuse surface: no rate limiting, no size limits, registry possibly web-readable, no audit log

- Unlimited guesses at the shared token; no lockout, no logging, no backoff → offline-style brute force of a possibly weak token.
- `file_get_contents('php://input')` with no body-size cap; `$rec['steps']` and fields stored verbatim → junk-bloat / DoS of the registry file.
- `$registry = __DIR__ . '/enroll-registry.json'` is written **next to the PHP file**. The README only instructs keeping the *token file* outside the webroot; on a typical "deploy on any PHP host" the registry (employee emails ↔ MACs ↔ tailnet IPs ↔ SSH fingerprints) is directly downloadable at `/server/enroll-registry.json`.
- Read-modify-write of the registry without a held lock (`LOCK_EX` only on the write) can drop concurrent enrollments.
- No per-request audit trail beyond the record's `ts`.

**Fix:** rate-limit per IP + token (fail2ban or app-level counter), enforce `Content-Length` cap (e.g. 64 KB), move the registry outside the webroot (alongside the token) and ship a deny rule (`.htaccess`/nginx location) as defense in depth, wrap read+write in `flock` or do atomic temp-file + `rename`, and append every accepted/rejected request to a log file.

### M5 — `EnrollBase`/`Hub` accept cleartext schemes; EnrollBase is implicit RCE-by-design

Beyond C1's verification gap: neither `$EnrollBase` nor `$Hub` is validated to be `https://`, and `$EnrollBase`'s name gives employees no hint that it causes **operator-controlled code execution with admin rights** on their machine. An attacker who can set the user's `ATLAS_ENROLL_BASE` env var (or trick the operator into `http://`) gets script execution without touching the repo.

**Fix:** enforce `^https://` for both parameters; rename to something honest (`-ToolHost` with a printed warning that its scripts will be executed); document exactly which scripts it serves.

---

## Low

### L1 — lint.yml: no explicit `permissions:` block; actions pinned by mutable tag
Fork PRs only parse/lint (safe — `Parser::ParseFile` and `php -l` do not execute repo code), but the workflow omits `permissions`, inheriting org defaults, and `actions/checkout@v4` is a mutable tag. **Fix:** add `permissions: contents: read` and pin the action by commit SHA.

### L2 — SSH private key unencrypted; `-N '""'` likely a quoting bug
`ssh-keygen -t ed25519 -N '""'` passes a literal `""` (two quote characters) as the passphrase in PowerShell, so the key is either unencrypted or protected by a trivial literal. Acceptable for automation but the key file sits unprotected in `%USERPROFILE%\.ssh`. **Fix:** generate with a real empty passphrase using `--%` or array-arg quoting (`& ssh-keygen -t ed25519 -f $key -N '' -C $UserEmail`), then rely on ssh-agent; note it in the docs.

### L3 — Enrollment data overstates what was installed
Native command failures don't throw in PowerShell: step 4 appends to `$installed` even when `winget install` exits non-zero, and steps `ai`/`ai-cli` are marked `$true` unconditionally. The registry (used for provisioning) can claim apps that aren't present. **Fix:** check `$LASTEXITCODE` after winget/npm and record actual outcomes in `steps`.

### L4 — Fallback Tailscale path installs from an unpinned URL with silent failures
`Invoke-WebRequest 'https://pkgs.tailscale.com/stable/tailscale-setup-latest.exe'` runs even when the winget path partially succeeded, and its catch only warns. Covered by C1/H1 for pinning; noted separately because the fallback increases exposure when winget is present. **Fix:** prefer winget exclusively or verify the fallback checksum before executing.

---

## README privacy-promise checklist

Promises audited against `bootstrap.ps1` as written (2026-12-28). Out-of-repo scripts (`atlas-join.ps1`, `atlas-enroll-full.ps1`) are **not auditable from this repo** and are marked as caveats.

| # | Promise | Verdict | Evidence / Notes |
|---|---|---|---|
| 1 | Never reads files, prompts, browser content or keystrokes | **Holds (this repo)** | `bootstrap.ps1` reads only its own generated `id_ed25519.pub` and does existence checks on `%APPDATA%\Thunderbird` (refuses to touch an existing profile). No file-content scanning, no prompt/screen capture, no browser or keystroke access anywhere in the audited code. **Caveat:** steps 5 and 8 execute out-of-repo scripts whose behavior cannot be verified here — move them in-repo to make the promise fully auditable. |
| 2 | Only the enrollment summary leaves the machine | **Holds (this repo)** | Exactly one outbound data POST: `$report` → `$Hub/enroll.php` (step 9), containing email, tag, host, OS, pubkey, fingerprint, MAC, Tailscale IP, app list, per-step ok flags — the same facts printed to console. The local copy `~/atlasos-enroll.json` is a write, not an exfil path. **Caveat:** the statistics heartbeat payload (`{email, host, ts, counts}`) lives in out-of-repo `atlas-join.ps1` — unverifiable; see item 3. |
| 3 | Statistics are opt-in | **FAILS** | Implementation is default-on with `-NoStats` as opt-out (step 8), contradicting README ("opt-in") and the in-script comment. Fix per M1: invert to an explicit `-Stats` switch. Until fixed, employees receive telemetry-shaped behavior they did not request. |
| 4 | Secrets (enroll token, Tailscale authkey) never live in the repo | **Holds** | No secrets in `bootstrap.ps1`, `atlas-update.ps1`, `server/enroll.php`, or the workflow; both come from env/params. Residual risk: command-line/history exposure (M2), which does not put secrets in the repo but does leak them on the machine. |
| 5 | Tailscale joins via interactive login, "no secret in repo" | **Holds, with note** | Default path is interactive `tailscale up`; the authkey path is optional via env. Keep authkeys ephemeral/one-time (M2). |
| 6 | Every step prints to console first and can be skipped | **Holds** | All steps `Info`/`Step` log; `-NoRemoteAssist`, `-NoMail`, `-NoStats` exist; enroll skips gracefully without a token. (Remote assist being default-on is disclosed — but see M1-style recommendation to invert defaults for admin-touching features.) |

**Overall:** promises 1, 2, 4, 5, 6 hold in the audited code; promise 3 (statistics opt-in) does not, and promises 1–2 are only as strong as two unaudited scripts fetched at runtime.

## Positive observations

- `hash_equals` for token comparison (timing-safe) and empty-token rejection.
- Enrollment token file stored under `/srv/atlas/secrets/`, outside the repo.
- TLS 1.2 forced; `-UseBasicParsing` used throughout.
- Existing Thunderbird profiles are detected and preserved rather than overwritten.
- Server whitelists fields (`$keep`) instead of storing the raw body (except `steps`).
- CI only parses/lints — it does not execute repo scripts, so PRs cannot trigger runner-side payload execution.

## Recommended priority order

1. C1: verify-before-execute for every fetched script/installer; in-repo the two external scripts.
2. H2: per-device tokens + server-side email binding and pubkey-change alerting.
3. H1: pinned releases with SHA256 manifest; stop pulling from `main`.
4. M1: invert statistics to opt-in (restores the README promise).
5. M2/M3: env-only secrets, protected task script location.
