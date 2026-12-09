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

const EXCEPTIONS = [];

const MAX_EXCEPTIONS = 0;

const SHARED_WASTE = [
  'components/waste/generators/GeneratorForm.tsx',
  'components/waste/generators/GeneratorMultiSelect.tsx',
  'components/waste/generators/GeneratorSelect.tsx',
  'components/waste/generators/GeneratorsPanel.tsx',
  'components/waste/generators/generators-api.ts',
  'components/waste/waste-classification-badges.tsx',
];

const MAX_SHARED_WASTE = 6;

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

const sharedWasteDir = join(SRC, 'components', 'waste');
const sharedWaste = existsSync(sharedWasteDir)
  ? sourceFiles(sharedWasteDir).map((file) => relative(SRC, file).split(sep).join('/'))
  : [];
for (const file of sharedWaste) {
  if (!SHARED_WASTE.includes(file)) {
    problems.push(`Pieza de residuos nueva en lo común: ${file}. Va en features/waste o por un punto de enganche`);
  }
}
for (const file of SHARED_WASTE) {
  if (!sharedWaste.includes(file)) {
    problems.push(`Pieza de residuos que ya no está en lo común, quítala de la lista: ${file}`);
  }
}
if (SHARED_WASTE.length > MAX_SHARED_WASTE) {
  problems.push(
    `Hay ${SHARED_WASTE.length} piezas de residuos en lo común y el máximo es ${MAX_SHARED_WASTE}: la lista solo puede bajar`,
  );
}

if (problems.length > 0) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log(
  `Arquitectura de la web en orden (${EXCEPTIONS.length} excepciones, ${SHARED_WASTE.length} piezas de residuos en lo común).`,
);
