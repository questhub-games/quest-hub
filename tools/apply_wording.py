# Applies a game's wording rules and reports what changed and what local words remain.
#   python3 tools/apply_wording.py <rules module> <in.html> <out.html>
import sys, re, importlib.util, collections
spec = importlib.util.spec_from_file_location('r', sys.argv[1]); R = importlib.util.module_from_spec(spec); spec.loader.exec_module(R)
s = open(sys.argv[2], encoding='utf-8').read()
unused = []
for pat, new in getattr(R, 'REGEX', []):
    s, n = re.subn(pat, new, s)
    if not n: unused.append('REGEX ' + pat[:60])
for old, new in R.RULES:
    n = s.count(old)
    if not n: unused.append(old[:70])
    s = s.replace(old, new)
left = {w: len(re.findall(re.escape(w), s)) for w in R.BANNED if w in s}
iowa = collections.Counter()
for m in re.finditer(r'Iowa', s): iowa[re.sub(r'\s+', ' ', s[max(0, m.start()-50):m.end()+40])] += 1
open(sys.argv[3], 'w', encoding='utf-8').write(s)
print('unused rules:', len(unused)); [print('   -', u) for u in unused]
print('banned words left:', left)
print('Iowa mentions left:', sum(iowa.values()))
for k, v in iowa.items(): print('   ', v, repr(k))
