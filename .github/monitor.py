"""Revisa cada sitio. Si uno se cae dos veces seguidas abre un issue (GitHub avisa al telefono).
Cuando vuelve, cierra el issue. Escribe data/uptime.json solo si algo cambia."""
import json, os, subprocess, time, urllib.request
from datetime import datetime, timezone

SITES = {
    'cplus': 'https://cgmillan1.github.io/cplus/',
    'sonec': 'https://cgmillan1.github.io/sonec/',
    'caccer': 'https://cgmillan1.github.io/caccer-motorsports/',
    'petit': 'https://cgmillan1.github.io/petit-atelier-events/',
    'grants': 'https://cgmillan1.github.io/Grants4you/',
    'oficina': 'https://cgmillan1.github.io/oficina-ia/',
}
PATH = 'data/uptime.json'

def check(url):
    for _ in range(2):
        try:
            t = time.time()
            req = urllib.request.Request(url, headers={'User-Agent': 'oficina-monitor'})
            with urllib.request.urlopen(req, timeout=20) as r:
                if r.status < 400:
                    return True, int((time.time() - t) * 1000)
        except Exception:
            pass
        time.sleep(10)
    return False, None

def gh(*args):
    return subprocess.run(['gh', *args], capture_output=True, text=True)

old = json.load(open(PATH)) if os.path.exists(PATH) else {'sites': {}}
now = datetime.now(timezone.utc).isoformat(timespec='seconds')
sites, changed = {}, False
for sid, url in SITES.items():
    ok, ms = check(url)
    prev = old['sites'].get(sid, {})
    st = 'ok' if ok else 'down'
    entry = {'state': st, 'since': prev.get('since', now) if prev.get('state') == st else now}
    if st != prev.get('state'):
        changed = True
        title = f'Sitio caido: {sid}'
        if st == 'down':
            gh('issue', 'create', '--title', title, '--body', f'El monitor no pudo abrir {url} a las {now} (dos intentos). Se cierra solo cuando vuelva.')
        elif prev:
            found = gh('issue', 'list', '--state', 'open', '--search', f'in:title "{title}"', '--json', 'number', '--jq', '.[].number').stdout.split()
            for n in found:
                gh('issue', 'close', n, '--comment', f'Volvio a funcionar a las {now}.')
    sites[sid] = entry
if changed or not os.path.exists(PATH):
    json.dump({'updated': now, 'sites': sites}, open(PATH, 'w'), indent=1)
    subprocess.run(['git', 'config', 'user.name', 'oficina-monitor'])
    subprocess.run(['git', 'config', 'user.email', 'monitor@users.noreply.github.com'])
    subprocess.run(['git', 'add', PATH])
    subprocess.run(['git', 'commit', '-m', 'Monitor: cambio de estado de sitios'])
    subprocess.run(['git', 'pull', '--rebase', '-q'])
    subprocess.run(['git', 'push', '-q'])
print(json.dumps(sites))
