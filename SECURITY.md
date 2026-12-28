# Security policy

- Found something exploitable? Email the operator directly or open a GitHub
  security advisory — **do not** open a public issue.
- Acknowledgement within 48 hours.
- Secrets (enroll tokens, Tailscale auth keys, mailbox passwords) never belong
  in this repository, in issues, or in chat. If one leaks, rotate first,
  discuss second.
- The bootstrap runs on employee machines: every change to `bootstrap.ps1`
  must keep the privacy promises in the README (no file, prompt or browser
  reading; every action printed to the console).
