import json
import os
import re
import sys
from pathlib import Path

SRC = Path(sys.argv[1]).resolve()
JOBS = json.loads(Path(sys.argv[2]).read_text(encoding='utf-8'))
EXTS = ('.ts', '.tsx')
IMPORT_STMT = re.compile(r"^import\s[\s\S]*?from\s+['\"]([^'\"]+)['\"];?\s*$|^import\s+['\"]([^'\"]+)['\"];?\s*$", re.M)


def resolve(base: Path, spec: str):
    if spec.startswith('@/'):
        target = SRC / spec[2:]
    elif spec.startswith('.'):
        target = base.parent / spec
    else:
        return None
    target = Path(os.path.normpath(target))
    for cand in [target] + [target.with_name(target.name + e) for e in EXTS] + [target / ('index' + e) for e in EXTS]:
        if cand.is_file():
            return cand
    return None


def respec(old_file: Path, new_file: Path, spec: str) -> str:
    if not spec.startswith('.'):
        return spec
    target = resolve(old_file, spec)
    if target is None:
        raise SystemExit(f'No se resuelve {spec} en {old_file}')
    if target.name.startswith('index.') and not spec.rstrip('/').endswith('index'):
        target = target.parent
    else:
        target = target.with_suffix('')
    rel = os.path.relpath(target, new_file.parent).replace(os.sep, '/')
    return rel if rel.startswith('.') else './' + rel


def route_block(text: str):
    start = text.index('export const Route')
    call = text.index('createFileRoute', start)
    open_paren = text.index(')(', call) + 1
    depth = 0
    for pos in range(open_paren, len(text)):
        if text[pos] == '(':
            depth += 1
        elif text[pos] == ')':
            depth -= 1
            if depth == 0:
                end = pos + 1
                if text[end:end + 1] == ';':
                    end += 1
                return start, end
    raise SystemExit('Bloque Route sin cerrar')


def parse_imports(text: str):
    imports = []
    for m in IMPORT_STMT.finditer(text):
        stmt = m.group(0)
        spec = m.group(1) or m.group(2)
        names = []
        head = stmt[: stmt.rfind('from')] if m.group(1) else ''
        type_only = head.startswith('import type')
        default = re.match(r"import\s+(?:type\s+)?([A-Za-z_$][\w$]*)\s*(?:,|from)", stmt) if m.group(1) else None
        if default and default.group(1) not in ('type',):
            names.append(('default', default.group(1), type_only))
        ns = re.search(r"\*\s+as\s+([A-Za-z_$][\w$]*)", head)
        if ns:
            names.append(('namespace', ns.group(1), type_only))
        braces = re.search(r"\{([\s\S]*)\}", head)
        if braces:
            for part in braces.group(1).split(','):
                part = part.strip()
                if not part:
                    continue
                is_type = type_only or part.startswith('type ')
                part = part[5:].strip() if part.startswith('type ') else part
                local = part.split(' as ')[-1].strip()
                names.append(('named', part, is_type, local) if ' as ' in part else ('named', part, is_type))
        imports.append({'stmt': stmt, 'spec': spec, 'names': names, 'side_effect': m.group(2) is not None})
    return imports


def local_name(entry):
    if entry[0] == 'named':
        return entry[3] if len(entry) == 4 else entry[1]
    return entry[1]


def render_import(spec, entries):
    default = [e for e in entries if e[0] == 'default']
    namespace = [e for e in entries if e[0] == 'namespace']
    named = [e for e in entries if e[0] == 'named']
    all_types = all(e[2] for e in entries)
    parts = []
    if default:
        parts.append(default[0][1])
    if namespace:
        parts.append('* as ' + namespace[0][1])
    if named:
        items = [('type ' if e[2] and not all_types else '') + e[1] for e in named]
        parts.append('{ ' + ', '.join(items) + ' }')
    keyword = 'import type ' if all_types and not default and not namespace else 'import '
    return f"{keyword}{', '.join(parts)} from '{spec}';"


def uses(text: str, name: str) -> bool:
    for m in re.finditer(r'(?<![\w$])' + re.escape(name) + r'(?![\w$])', text):
        before = text[max(0, m.start() - 3):m.start()]
        if before.endswith('.') and not before.endswith('...'):
            continue
        return True
    return False


def top_level_decls(text: str):
    found = {}
    for m in re.finditer(r'^(export\s+)?(?:async\s+)?(function|const|let|type|interface|class|enum)\s+([A-Za-z_$][\w$]*)', text, re.M):
        found[m.group(3)] = m.group(2)
    return found


for job in JOBS:
    route_file = SRC / job['route']
    page_file = SRC / job['page']
    route_id = job['id']
    text = route_file.read_text(encoding='utf-8')
    start, end = route_block(text)
    block = text[start:end]
    component = re.search(r'component:\s*([A-Za-z_$][\w$]*)', block).group(1)
    imports = parse_imports(text)
    body = IMPORT_STMT.sub('', text[:start] + text[end:]).strip('\n') + '\n'
    decls = top_level_decls(body)

    route_imports = {}
    page_imports = {}
    for imp in imports:
        for entry in imp['names']:
            name = local_name(entry)
            if uses(block, name) and name != 'createFileRoute':
                route_imports.setdefault(imp['spec'], []).append(entry)
            if uses(body, name):
                page_imports.setdefault(imp['spec'], []).append(entry)

    exported = [component] + [name for name in decls if name != component and uses(block, name)]
    for name in exported:
        body = re.sub(r'^(?!export )((?:async\s+)?(?:function|const|let|type|interface|class|enum)\s+' + re.escape(name) + r'\b)', r'export \1', body, count=1, flags=re.M)

    uses_route_api = re.search(r'(?<![\w$.])Route\.', body) is not None
    if uses_route_api:
        body = re.sub(r'(?<![\w$.])Route\.', 'routeApi.', body)
        router = page_imports.setdefault('@tanstack/react-router', [])
        if not any(local_name(e) == 'getRouteApi' for e in router):
            router.append(('named', 'getRouteApi', False))

    body = re.sub(r"(import\(\s*['\"])([^'\"]+)(['\"])", lambda m: m.group(1) + respec(route_file, page_file, m.group(2)) + m.group(3), body)
    page_lines = [render_import(respec(route_file, page_file, spec), entries) for spec, entries in page_imports.items() if entries]
    for imp in imports:
        if imp['side_effect']:
            page_lines.append(f"import '{respec(route_file, page_file, imp['spec'])}';")
    page_text = '\n'.join(page_lines) + '\n\n'
    if uses_route_api:
        page_text += f"const routeApi = getRouteApi('{route_id}');\n\n"
    page_text += body
    page_file.parent.mkdir(parents=True, exist_ok=True)
    if page_file.exists():
        raise SystemExit(f'Ya existe {page_file}')
    page_file.write_text(page_text, encoding='utf-8')

    page_spec = os.path.relpath(page_file.with_suffix(''), route_file.parent).replace(os.sep, '/')
    page_spec = page_spec if page_spec.startswith('.') else './' + page_spec
    router_names = [('named', 'createFileRoute', False)] + [e for e in route_imports.pop('@tanstack/react-router', []) if local_name(e) != 'createFileRoute']
    route_lines = [render_import('@tanstack/react-router', router_names)]
    route_lines += [render_import(spec, entries) for spec, entries in route_imports.items()]
    route_lines.append(render_import(page_spec, [('named', name, decls.get(name) in ('type', 'interface')) for name in exported]))
    route_file.write_text('\n'.join(route_lines) + '\n\n' + block + '\n', encoding='utf-8')
    supp = SRC.parent / 'eslint-suppressions.json'
    if supp.is_file():
        data = json.loads(supp.read_text(encoding='utf-8'))
        key = 'src/' + job['route']
        if key in data:
            data['src/' + job['page']] = data.pop(key)
            supp.write_text(json.dumps(data, indent=2) + chr(10), encoding='utf-8')
    print(f"{job['route']} -> {job['page']} ({component}{', routeApi' if uses_route_api else ''}{', exporta ' + ', '.join(exported[1:]) if len(exported) > 1 else ''})")
