#!/bin/bash
cd /srv/atlas/stacks/evolution
echo "== ports in compose.json =="
python3 - <<'PY'
import json
c = json.load(open('compose.json'))
for name, s in c.get('services', {}).items():
    if 'ports' in s:
        print(name, json.dumps(s['ports']))
PY
echo "== fix binding to all interfaces =="
python3 - <<'PY'
import json
c = json.load(open('compose.json'))
changed = False
for name, s in c.get('services', {}).items():
    if 'ports' in s and name == 'evolution-v2':
        new = []
        for p in s['ports']:
            if isinstance(p, str) and p.startswith('100.109.245.16:'):
                new.append(p.split(':', 1)[1])
                changed = True
            elif isinstance(p, dict) and str(p.get('host_ip', '')) == '100.109.245.16':
                p.pop('host_ip', None)
                new.append(p)
                changed = True
            else:
                new.append(p)
        s['ports'] = new
if changed:
    json.dump(c, open('compose.json', 'w'), indent=2)
print('changed:', changed)
PY
if [ "$changed" = "True" ] || python3 -c "import json,sys; sys.exit(0 if '100.109.245.16' in open('compose.json').read() else 1)"; then
  echo "== recreate =="
  docker compose -f compose.json up -d 2>&1 | tail -2
  sleep 30
  curl -s -o /dev/null -w "localhost-18121: %{http_code}\n" --max-time 8 http://127.0.0.1:18121/
  docker ps --format "{{.Names}}: {{.Status}}" | grep -i evolution | head -1
else
  echo "nothing to fix"
  docker compose -f compose.json up -d 2>&1 | tail -1
  sleep 25
  curl -s -o /dev/null -w "localhost-18121: %{http_code}\n" --max-time 8 http://127.0.0.1:18121/
  docker ps --format "{{.Names}}: {{.Status}}" | grep -i evolution | head -1
fi
