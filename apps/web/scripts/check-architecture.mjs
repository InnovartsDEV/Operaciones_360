import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, normalize, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const SRC = join(dirname(fileURLToPath(import.meta.url)), '..', 'src');

const SHARED = ['components', 'lib', 'hooks'];

const ALLOWED = {
  shared: ['shared'],
  'features/core': ['shared'],
  'features/tms': ['features/core', 'shared'],
  'features/yms': ['features/tms', 'features/core', 'shared'],
  'features/pom': ['features/tms', 'features/core', 'shared'],
  'features/waste': ['*'],
  'features/integrations': ['*'],
};

const EXCEPTIONS = [
  'components/WasteRequestVehiclesSection -> features/tms/scheduling',
  'components/WeighingTab -> features/tms/scheduling',
  'components/driver-portal -> features/tms/scheduling',
  'components/forms -> features/tms/scheduling',
];

const MAX_EXCEPTIONS = 4;

const IMPORT = /(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g;
const EXTENSIONS = ['.ts', '.tsx'];

function sourceFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return EXTENSIONS.some((ext) => entry.name.endsWith(ext)) &&
      entry.name !== 'routeTree.gen.ts'
      ? [path]
      : [];
  });
}

function resolveImport(file, spec) {
  let target;
  if (spec.startsWith('@/')) target = join(SRC, spec.slice(2));
  else if (spec.startsWith('.')) target = normalize(join(dirname(file), spec));
  else return null;
  const candidates = [
    target,
    ...EXTENSIONS.map((ext) => target + ext),
    ...EXTENSIONS.map((ext) => join(target, 'index' + ext)),
  ];
  return (
    candidates.find((path) => existsSync(path) && statSync(path).isFile()) ??
    null
  );
}

function segmentsOf(file) {
  return relative(SRC, file).split(sep);
}

function areaOf(segments) {
  if (segments[0] === 'features' && segments.length > 2) {
    return `features/${segments[1]}`;
  }
  if (SHARED.includes(segments[0])) return 'shared';
  return null;
}

function unitOf(segments) {
  if (segments[0] === 'features') return segments.slice(0, 3).join('/');
  const unit = segments.length > 2 ? segments[1] : segments[1].replace(/\.tsx?$/, '');
  return `${segments[0]}/${unit}`;
}

function crossAreaImports() {
  const found = new Map();
  for (const file of sourceFiles(SRC)) {
    const from = segmentsOf(file);
    const fromArea = areaOf(from);
    if (!fromArea) continue;
    for (const match of readFileSync(file, 'utf8').matchAll(IMPORT)) {
      const target = resolveImport(file, match[1]);
      if (!target) continue;
      const to = segmentsOf(target);
      const toArea = areaOf(to);
      if (!toArea || toArea === fromArea) continue;
      const allowed = ALLOWED[fromArea] ?? [];
      if (allowed.includes('*') || allowed.includes(toArea)) continue;
      const edge = `${unitOf(from)} -> ${unitOf(to)}`;
      if (!found.has(edge)) found.set(edge, relative(SRC, file));
    }
  }
  return found;
}

const imports = crossAreaImports();
const problems = [];

const unknownAreas = readdirSync(join(SRC, 'features'), { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => `features/${entry.name}`)
  .filter((area) => !(area in ALLOWED));
for (const area of unknownAreas) problems.push(`Área desconocida: ${area}`);

for (const [edge, file] of imports) {
  if (!EXCEPTIONS.includes(edge)) {
    problems.push(`Import no permitido: ${edge} (${file})`);
  }
}
for (const edge of EXCEPTIONS) {
  if (!imports.has(edge)) {
    problems.push(`Excepción que ya no ocurre, quítala: ${edge}`);
  }
}
if (EXCEPTIONS.length > MAX_EXCEPTIONS) {
  problems.push(
    `Hay ${EXCEPTIONS.length} excepciones y el máximo es ${MAX_EXCEPTIONS}: la lista solo puede bajar`,
  );
}

if (problems.length > 0) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log(
  `Arquitectura de la web en orden (${EXCEPTIONS.length} excepciones).`,
);
