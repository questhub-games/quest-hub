# Builds a game for Quest Hub: wording rules + Apps Script stand-in + the game's Quest Hub server file.
#   python3 tools/port.py <gameId> <source.html> <wording rules .py>
import sys, os, subprocess
gid, src, rules = sys.argv[1:4]
root = os.path.join(os.path.dirname(__file__), '..')
tmp = '/tmp/port_' + gid + '.html'
r = subprocess.run([sys.executable, os.path.join(root, 'tools/apply_wording.py'), rules, src, tmp], capture_output=True, text=True)
print(r.stdout[:600]);
if 'banned words left: {}' not in r.stdout: sys.exit('banned local words remain; fix the rules first')
s = open(tmp, encoding='utf-8').read()
server = open(os.path.join(root, 'tools/servers', gid + '.js'), encoding='utf-8').read()
inject = ('<script src="../../js/questhub-sdk.js"></script>\n<script src="../../js/gas-shim.js"></script>\n'
          '<script src="../../js/qh-voice.js"></script>\n<script>\n' + server + '\n</script>\n')
i = s.lower().find('<head>'); assert i >= 0
s = s[:i + 6] + '\n' + inject + s[i + 6:]
out = os.path.join(root, 'public/games', gid); os.makedirs(os.path.join(out, 'voice'), exist_ok=True)
open(os.path.join(out, 'index.html'), 'w', encoding='utf-8').write(s)
mf = os.path.join(out, 'voice/manifest.json')
if not os.path.exists(mf): open(mf, 'w').write('{"voice":"rex","files":{}}')
print('wrote', gid, len(s))
