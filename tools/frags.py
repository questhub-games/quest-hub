import re, sys
s=open(sys.argv[1],encoding='utf-8').read()
pat=re.compile(sys.argv[2])
seen=set(); out=[]
for m in pat.finditer(s):
    a=m.start()
    st=max(s.rfind("'",0,a), s.rfind('"',0,a), s.rfind('`',0,a), s.rfind('>',0,a))+1
    ends=[x for x in [s.find("'",a), s.find('"',a), s.find('`',a), s.find('<',a)] if x>0]
    en=min(ends); frag=s[st:en]
    if frag in seen: continue
    seen.add(frag); out.append(frag)
for i,f in enumerate(out): print(f'{i}\t{f[:260]}')
