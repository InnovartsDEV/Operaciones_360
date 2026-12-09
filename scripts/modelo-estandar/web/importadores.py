import os, re, sys
from pathlib import Path
SRC = Path(sys.argv[1]).resolve()
targets = sys.argv[2:]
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
importers = {}
for f in files:
    for m in SPEC.finditer(f.read_text(encoding='utf-8')):
        t = resolve(f, m.group(1))
        if t: importers.setdefault(t, set()).add(f)
def area(p):
    parts = p.relative_to(SRC).parts
    if parts[0] == 'features': return '/'.join(parts[:3])
    if parts[0] in ('components', 'lib', 'hooks'): return 'shared:' + '/'.join(parts[:2])
    return parts[0]
for t in targets:
    path = SRC / t
    users = sorted({area(u) + ('' if not u.relative_to(SRC).parts[0] in ('components','lib','hooks') else '') for u in importers.get(path, set())})
    shared = sorted(str(u.relative_to(SRC)).replace(os.sep,'/') for u in importers.get(path, set()) if u.relative_to(SRC).parts[0] in ('components','lib','hooks'))
    print(f'{t}: {len(importers.get(path, set()))} importadores; comunes: {shared if shared else "-"}')
