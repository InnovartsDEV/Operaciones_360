import os
import re
import sys
from datetime import datetime, timezone

UUID = re.compile(r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}")
SEP = r"(?:\\\\|\\|/)"
UPLOADS = re.compile(r"[A-Za-z]:" + SEP + r"[^'\"]*?apps" + SEP + "api" + SEP + "uploads" + SEP)


def load(folder):
    folder = os.path.abspath(folder)
    if os.name == "nt":
        folder = "\\\\?\\" + folder
    files = {}
    for name in sorted(os.listdir(folder)):
        with open(os.path.join(folder, name), "rb") as f:
            files[name] = UPLOADS.sub("<uploads>/", f.read().decode("utf-8", "replace"))
    return files


def uuids(files):
    found = set()
    for name, text in files.items():
        found.update(UUID.findall(name))
        found.update(UUID.findall(text))
    return found


before, after = load(sys.argv[1]), load(sys.argv[2])
only_before = sorted(uuids(before) - uuids(after))
only_after = sorted(uuids(after) - uuids(before))
print(f"ids solo en el antes: {len(only_before)}, solo en el despues: {len(only_after)}")
if len(only_before) != len(only_after):
    print("no se pueden emparejar")
    sys.exit(1)
mapping = dict(zip(only_after, only_before))
for a, b in mapping.items():
    print(f"  {b} <- {a}")


TODAY = re.compile(datetime.now(timezone.utc).strftime("%Y-%m-%d") + r"T\d\d:\d\d:\d\d(\.\d+)?Z")


def remap(text):
    return TODAY.sub("<hoy>", UUID.sub(lambda m: mapping.get(m.group(0), m.group(0)), text))


before = {name: TODAY.sub("<hoy>", text) for name, text in before.items()}


after = {remap(name): remap(text) for name, text in after.items()}
missing = sorted(set(before) - set(after))
extra = sorted(set(after) - set(before))
changed = sorted(n for n in set(before) & set(after) if before[n] != after[n])
for n in missing:
    print(f"falta: {n}")
for n in extra:
    print(f"sobra: {n}")
for n in changed:
    print(f"cambia: {n}")
print(f"{len(before)} archivos, {len(missing) + len(extra) + len(changed)} diferencias")
sys.exit(1 if missing or extra or changed else 0)
