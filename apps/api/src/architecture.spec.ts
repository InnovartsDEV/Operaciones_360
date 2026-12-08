import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';

const MODULES_ROOT = join(__dirname, 'modules');

const ALLOWED: Record<string, readonly string[]> = {
  platform: [],
  core: ['platform'],
  tms: ['core', 'platform'],
  yms: ['tms', 'core', 'platform'],
  pom: ['tms', 'core', 'platform'],
  waste: ['pom', 'tms', 'yms', 'core', 'platform'],
  integrations: ['pom', 'tms', 'core', 'platform'],
};

const EXCEPTIONS: readonly string[] = [
  'core/ai -> pom/waste-requests',
  'core/ai -> tms/axle-configurations',
  'core/ai -> tms/clients',
  'core/ai -> tms/fixed-routes',
  'core/ai -> tms/route-scheduling.module',
  'core/ai -> tms/tariffs',
  'core/ai -> tms/vehicles',
  'core/ai -> tms/waste-types',
  'core/ai -> waste/disposal-sites',
  'core/ai -> waste/treatments',
  'core/ai -> yms/scales',
  'pom/client-portal -> integrations/siesa',
  'pom/client-portal -> yms/delivery-proposals',
  'pom/client-portal -> yms/disposal-trips',
  'pom/scheduling-integration -> waste/scheduling-adapters',
  'pom/scheduling-integration -> waste/treatments',
  'pom/waste-requests -> integrations/siesa',
  'pom/waste-requests -> integrations/template-engine',
  'pom/waste-requests -> waste/domain',
  'pom/waste-requests -> waste/treatments',
  'pom/waste-requests -> yms/delivery-proposals',
  'tms/clients -> integrations/siesa',
  'tms/clients -> pom/client-portal',
  'tms/clients -> pom/waste-requests',
  'tms/driver-portal -> yms/disposal-trips',
  'tms/driver-portal -> yms/weighing-settings',
  'tms/fixed-routes -> waste/disposal-sites',
  'tms/route-scheduling.module -> yms/disposal-trips',
  'tms/route-scheduling.module -> yms/weighing-settings',
  'tms/scheduled-services -> yms/weighing-settings',
  'yms/delivery-proposals -> pom/waste-requests',
];

const MAX_EXCEPTIONS = 31;

const IMPORT = /(?:from|import\()\s*'(\.[^']+)'/g;

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return entry.name.endsWith('.ts') ? [path] : [];
  });
}

function unitOf(segments: string[]): string {
  const unit =
    segments.length > 2 ? segments[1] : segments[1].replace(/\.ts$/, '');
  return `${segments[0]}/${unit}`;
}

function crossAreaImports(): Map<string, string> {
  const found = new Map<string, string>();
  for (const file of sourceFiles(MODULES_ROOT)) {
    const from = relative(MODULES_ROOT, file).split(sep);
    for (const match of readFileSync(file, 'utf8').matchAll(IMPORT)) {
      const to = relative(MODULES_ROOT, resolve(dirname(file), match[1])).split(
        sep,
      );
      if (to[0] === '..' || to[0] === from[0]) continue;
      if (ALLOWED[from[0]]?.includes(to[0])) continue;
      const edge = `${unitOf(from)} -> ${unitOf(to)}`;
      if (!found.has(edge)) found.set(edge, relative(MODULES_ROOT, file));
    }
  }
  return found;
}

describe('architecture', () => {
  const imports = crossAreaImports();

  it('every folder under modules/ is a known area', () => {
    const areas = readdirSync(MODULES_ROOT, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name);
    expect(areas.filter((area) => !(area in ALLOWED))).toEqual([]);
  });

  it('no import crosses areas outside the allowed directions', () => {
    const unexpected = [...imports]
      .filter(([edge]) => !EXCEPTIONS.includes(edge))
      .map(([edge, file]) => `${edge} (${file})`);
    expect(unexpected).toEqual([]);
  });

  it('the exception list only shrinks: remove exceptions that no longer happen', () => {
    expect(EXCEPTIONS.filter((edge) => !imports.has(edge))).toEqual([]);
  });

  it('the exception list never grows: lower MAX_EXCEPTIONS when one is removed', () => {
    expect(EXCEPTIONS.length).toBeLessThanOrEqual(MAX_EXCEPTIONS);
  });
});
