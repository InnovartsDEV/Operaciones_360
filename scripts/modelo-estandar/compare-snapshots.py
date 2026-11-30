import json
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


allowed_added = set(sys.argv[3].split(",")) if len(sys.argv) > 3 else set()
before, after = load(sys.argv[1]), load(sys.argv[2])


def drop_added(old, new):
    if isinstance(old, dict) and isinstance(new, dict):
        return {k: drop_added(old.get(k), v) for k, v in new.items() if k in old or k not in allowed_added}
    if isinstance(old, list) and isinstance(new, list):
        return [drop_added(old[i] if i < len(old) else None, v) for i, v in enumerate(new)]
    return new


added_seen = 0
if allowed_added:
    for name in list(after):
        if name.endswith(".json") and name in before:
            try:
                old_json, new_json = json.loads(before[name]), json.loads(after[name])
            except ValueError:
                continue
            trimmed = drop_added(old_json, new_json)
            if trimmed != new_json:
                added_seen += 1
                after[name] = json.dumps(trimmed, indent=1, sort_keys=True) + "\n"
                before[name] = json.dumps(old_json, indent=1, sort_keys=True) + "\n"
    print(f"campos nuevos aceptados ({','.join(sorted(allowed_added))}) en {added_seen} archivos")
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
