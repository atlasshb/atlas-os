# Mailbox quest — resume here (WSL wedge deferred 28-12 ~13:15)

State: `/srv/atlas/secrets/raisdim-ghaith-mail.pw` exists (Dec 24, 24 bytes) —
Ghaith's raisdim.nl mailbox password was provisioned but never delivered to him.
Unverified: whether the account actually exists in stalwart.

Probe script ready: `mail-probe.sh` (checks fallback-admin creds from container
config, then `stalwart-cli account get ghaith@raisdim.nl`, masks secrets).

Run when WSL recovers:

```bash
wsl.exe -d Ubuntu-22.04 -u root -- bash -lc 'docker cp /mnt/c/Users/Gebruiker/atlas-os/mail-probe.sh atlas-stalwart:/tmp/probe.sh && docker exec atlas-stalwart sh /tmp/probe.sh'
```

If account exists → deliver password:
```bash
wsl.exe -d Ubuntu-22.04 -u root -- bash -lc 'install -m 600 -o ghaith -g interns /srv/atlas/secrets/raisdim-ghaith-mail.pw /home/ghaith/mail-password.txt && echo delivered'
```
Then Thunderbird (profile already seeded in bootstrap) works: ghaith@raisdim.nl,
IMAP mail.raisdim.nl? (confirm server hostname) + that password. Update issue #13.
