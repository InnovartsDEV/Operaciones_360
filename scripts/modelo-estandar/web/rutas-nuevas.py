import re, sys
MAP = [
    ('tarifas-residuo', 'tariffs/items'),
    ('tarifas-vehiculo', 'tariffs/vehicles'),
    ('waste-requests', 'orders'),
    ('waste-types', 'items'),
    ('fixed-routes', 'route-templates'),
    ('scheduled-services', 'trip-stops'),
    ('route-schedule', 'schedule'),
    ('transportation-companies', 'carriers'),
    ('driver-crew-members', 'crew-members'),
    ('weighing', 'weighings'),
    ('client-portal', 'customer-portal'),
    ('siesa', 'integrations/siesa'),
]
LEGACY = '|'.join(re.escape(old) for old, _ in MAP)
NEW = dict(MAP)
PAT = re.compile(r"""(?P<lead>["'`](?:(?:GET|POST|PATCH|PUT|DELETE) )?(?:/api/|/)?(?:clients/(?:[^"'`/\s]+)/)?)(?P<old>""" + LEGACY + r""")(?![\w-])""")
total = 0
for path in sys.argv[1:]:
    text = open(path, encoding='utf-8').read()
    new, n = PAT.subn(lambda m: m.group('lead') + NEW[m.group('old')], text)
    if n:
        open(path, 'w', encoding='utf-8', newline='').write(new)
        total += n
        print(f'{path}: {n}')
print('total', total)
