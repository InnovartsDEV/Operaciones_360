import json, re, subprocess, sys

JOBS = json.load(open(sys.argv[1], encoding='utf-8'))
REV = sys.argv[2] if len(sys.argv) > 2 else 'HEAD'
IMP = re.compile(r"^import\s[\s\S]*?from\s+['\"][^'\"]+['\"];?\s*$|^import\s+['\"][^'\"]+['\"];?\s*$", re.M)


def norm(text):
    text = IMP.sub('', text)
    text = re.sub(r"^const routeApi = getRouteApi\('[^']+'\);\s*$", '', text, flags=re.M)
    text = text.replace('routeApi.', 'Route.')
    text = re.sub(r"import\(\s*['\"][^'\"]*/([^/'\"]+)['\"]", r"import('\1'", text)
    text = re.sub(r'^export ((?:async\s+)?(?:function|const|let|type|interface|class|enum)\s)', r'\1', text, flags=re.M)
    return re.sub(r'\s+', ' ', text).strip()


def route_block(text):
    start = text.index('export const Route')
    open_paren = text.index(')(', text.index('createFileRoute', start)) + 1
    depth = 0
    for pos in range(open_paren, len(text)):
        if text[pos] == '(':
            depth += 1
        elif text[pos] == ')':
            depth -= 1
            if depth == 0:
                end = pos + 1
                return start, end + (1 if text[end:end + 1] == ';' else 0)


different = 0
for job in JOBS:
    original = subprocess.run(['git', 'show', f'{REV}:apps/web/src/' + job['route']], capture_output=True, text=True, encoding='utf-8').stdout
    start, end = route_block(original)
    page = open('src/' + job['page'], encoding='utf-8').read()
    if norm(original[:start] + original[end:]) != norm(page):
        different += 1
        print('DISTINTO', job['page'])
print(f'páginas distintas: {different} de {len(JOBS)}')
