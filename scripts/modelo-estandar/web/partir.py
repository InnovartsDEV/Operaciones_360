import re, sys, json
from pathlib import Path
src = Path(sys.argv[1]); plan = json.loads(Path(sys.argv[2]).read_text(encoding='utf-8')); write = len(sys.argv) > 3
lines = src.read_text(encoding='utf-8').split('\n')
imp_end = max(i for i, l in enumerate(lines) if l.startswith('import '))
header = lines[:imp_end + 1]
IMP = re.compile(r"^import\s+(type\s+)?(.*?)\s+from\s+(['\"][^'\"]+['\"]);?$")
imports = []
for l in header:
    m = IMP.match(l)
    if not m: raise SystemExit('import no reconocido: ' + l)
    whole_type, clause, spec = m.groups()
    default = None; ns = None; named = []
    c = clause.strip()
    mm = re.match(r"^\*\s+as\s+(\w+)$", c)
    if mm: ns = mm.group(1)
    else:
        mm = re.match(r"^(\w+)?\s*,?\s*(\{(.*)\})?$", c)
        default = mm.group(1); 
        if mm.group(3) is not None:
            for part in [p.strip() for p in mm.group(3).split(',') if p.strip()]:
                t = part.startswith('type ')
                p = part[5:] if t else part
                local = p.split(' as ')[-1].strip()
                named.append((part, local, t))
    imports.append(dict(type=bool(whole_type), default=default, ns=ns, named=named, spec=spec))
DECL = re.compile(r"^(export\s+)?(?:async\s+)?(?:function|const|let|type|interface|class|enum)\s+(\w+)")
chunks = {}
for name, ranges in plan['chunks'].items():
    body = []
    for a, b in ranges: body += lines[a - 1:b]
    chunks[name] = body
owner = {}
types = set()
for name, body in chunks.items():
    for l in body:
        m = DECL.match(l)
        if m:
            owner[m.group(2)] = name
            if re.match(r"^(export\s+)?(type|interface)\s", l): types.add(m.group(2))
def uses(body, ident):
    text = '\n'.join(l for l in body if not DECL.match(l) or DECL.match(l).group(2) != ident)
    return re.search(r'(?<![\w$])(?:(?<=\.\.\.)|(?<!\.))' + re.escape(ident) + r'(?![\w$])', text) is not None
needed_exports = {}
cross = {}
for name, body in chunks.items():
    for ident, own in owner.items():
        if own != name and uses(body, ident):
            cross.setdefault(name, {}).setdefault(own, []).append(ident)
            needed_exports.setdefault(own, set()).add(ident)
print(json.dumps(cross, indent=1))
if not write: sys.exit()
paths = plan['files']
import os
def relspec(frm, to):
    r = os.path.relpath(Path(to).with_suffix(''), Path(frm).parent).replace(os.sep, '/')
    return r if r.startswith('.') else './' + r
for name, body in chunks.items():
    out_path = paths[name]
    text_body = '\n'.join(body)
    out = []
    for im in imports:
        parts = []
        d = im['default'] if im['default'] and uses(body, im['default']) else None
        ns = im['ns'] if im['ns'] and uses(body, im['ns']) else None
        named = [p for p, local, t in im['named'] if uses(body, local)]
        if not (d or ns or named): continue
        spec = im['spec']
        q = spec[0]
        if ns: clause = f'* as {ns}'
        else:
            clause = ', '.join(([d] if d else []) + (['{ ' + ', '.join(named) + ' }'] if named else []))
        out.append(f"import {'type ' if im['type'] else ''}{clause} from {spec};")
    for own, idents in sorted(cross.get(name, {}).items()):
        out.append(f"import {{ {', '.join(('type ' + i if i in types else i) for i in sorted(idents))} }} from '{relspec(out_path, paths[own])}';")
    new_body = []
    for l in body:
        m = DECL.match(l)
        if m and not m.group(1) and m.group(2) in needed_exports.get(name, set()):
            l = 'export ' + l
        new_body.append(l)
    while new_body and not new_body[0].strip(): new_body.pop(0)
    content = '\n'.join(out) + '\n\n' + '\n'.join(new_body).rstrip() + '\n'
    content = re.sub(r'\n{3,}', '\n\n', content)
    Path(out_path).parent.mkdir(parents=True, exist_ok=True)
    Path(out_path).write_text(content, encoding='utf-8')
    print('escrito', out_path, len(content.split(chr(10))))
