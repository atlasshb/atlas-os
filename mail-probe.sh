#!/bin/sh
CFG=/opt/stalwart/etc/config.toml
echo "== fallback-admin block =="
B=$(sed -n "/fallback-admin/,/^\[/p" "$CFG")
U=$(echo "$B" | sed -n "s/.*user = \"\(.*\)\".*/\1/p" | head -1)
S=$(echo "$B" | sed -n "s/.*secret = \"\(.*\)\".*/\1/p" | head -1)
echo "user=$U secret-len=${#S}"
if [ -n "$S" ] && [ "${S#%}" = "$S" ]; then
  echo "== account check =="
  stalwart-cli -u http://127.0.0.1:8080 -a "$U:$S" account get ghaith@raisdim.nl 2>&1 | head -12
else
  echo "secret is env-ref or missing:"
  echo "$B" | sed -E "s/(secret[^\"]*\"?).*/\1.../"
fi
echo "== accounts matching ghaith =="
grep -n "ghaith" "$CFG" 2>/dev/null | head -5
