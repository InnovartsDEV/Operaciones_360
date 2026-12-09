import os, re, sys
from pathlib import Path
SRC = Path(sys.argv[1]).resolve()
ROOTS = [r.rstrip('/') for r in sys.argv[2].split(',')]
EXTS = ('.ts', '.tsx')
SPEC = re.compile(r"""(?:from|import)\s*\(?\s*['"]([^'"]+)['"]""")
def resolve(base, spec):
    if spec.startswith('@/'): t = SRC / spec[2:]
    elif spec.startswith('.'): t = base.parent / spec
    else: return None
    t = Path(os.path.normpath(t))
    for c in [t] + [t.with_name(t.name + e) for e in EXTS] + [t / ('index' + e) for e in EXTS]:
        if c.is_file(): return c
    return None
files = [p for p in SRC.rglob('*') if p.suffix in EXTS and p.name != 'routeTree.gen.ts']
rel = lambda p: p.relative_to(SRC).as_posix()
importers = {}
for f in files:
    for m in SPEC.finditer(f.read_text(encoding='utf-8')):
        t = resolve(f, m.group(1))
        if t and t != f: importers.setdefault(t, set()).add(f)
def is_root(p):
    r = rel(p)
    return any(r == x or r.startswith(x + '/') or r.startswith(x + '.') or r.startswith(x + '_') for x in ROOTS)
shared = [f for f in files if rel(f).split('/')[0] in ('components','lib','hooks') and not rel(f).startswith('components/ui/')]
owned = set(f for f in files if is_root(f))
changed = True
while changed:
    changed = False
    for f in shared:
        if f in owned: continue
        imps = importers.get(f, set())
        if imps and all(i in owned for i in imps):
            owned.add(f); changed = True
for f in sorted(owned, key=rel):
    if f in shared: print(rel(f))
