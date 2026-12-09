import json, os, re, subprocess, sys
from pathlib import Path

SRC = Path(sys.argv[1]).resolve()
MOVES = json.loads(Path(sys.argv[2]).read_text(encoding='utf-8'))
EXTS = ('.ts', '.tsx')
SPEC = re.compile(r"""((?:from|import)\s*\(?\s*['"])([^'"]+)(['"])""")

def files():
    return [p for p in SRC.rglob('*') if p.suffix in EXTS and p.name != 'routeTree.gen.ts']

def resolve(base: Path, spec: str):
    if spec.startswith('@/'):
        target = SRC / spec[2:]
    elif spec.startswith('.'):
        target = (base.parent / spec)
    else:
        return None
    target = Path(os.path.normpath(target))
    for cand in [target] + [target.with_name(target.name + e) for e in EXTS] + [target / ('index' + e) for e in EXTS]:
        if cand.is_file():
            return cand
    return None

def moved(path: Path):
    rel = path.relative_to(SRC).as_posix()
    for src, dst in MOVES:
        if rel == src or rel.startswith(src + '/'):
            return SRC / (dst + rel[len(src):])
    return path

def spec_for(from_file: Path, target: Path, original: str, resolved: Path):
    tail = ''
    if resolved.name.startswith('index.') and not original.rstrip('/').endswith('index'):
        target = target.parent
    else:
        target = target.with_suffix('')
    if original.startswith('@/'):
        return '@/' + target.relative_to(SRC).as_posix()
    rel = os.path.relpath(target, from_file.parent).replace(os.sep, '/')
    return rel if rel.startswith('.') else './' + rel

plan = {}
for f in files():
    text = f.read_text(encoding='utf-8')
    new_f = moved(f)
    def repl(m):
        spec = m.group(2)
        target = resolve(f, spec)
        if target is None:
            return m.group(0)
        new_target = moved(target)
        if new_f == f and new_target == target:
            return m.group(0)
        return m.group(1) + spec_for(new_f, new_target, spec, target) + m.group(3)
    new_text = SPEC.sub(repl, text)
    if new_text != text:
        plan[f] = new_text

for f, text in plan.items():
    f.write_text(text, encoding='utf-8')
for src, dst in MOVES:
    (SRC / dst).parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(['git', 'mv', str(SRC / src), str(SRC / dst)], check=True)
supp = SRC.parent / 'eslint-suppressions.json'
if supp.is_file():
    data = json.loads(supp.read_text(encoding='utf-8'))
    renamed = {}
    for key, value in data.items():
        path = SRC.parent / key
        renamed[moved(path).relative_to(SRC.parent).as_posix() if path.is_relative_to(SRC) else key] = value
    supp.write_text(json.dumps(renamed, indent=2) + chr(10), encoding='utf-8')
print(f'imports reescritos en {len(plan)} archivos; {len(MOVES)} movimientos')
