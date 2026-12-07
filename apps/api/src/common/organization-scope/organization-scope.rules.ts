import { Prisma } from '@prisma/client';

export type OrganizationScopeMode = 'off' | 'warn' | 'strict';

const LIBRARY_MANAGED_MODELS = new Set([
  'Member',
  'Invitation',
  'OrganizationRole',
]);

export const ORGANIZATION_SCOPED_MODELS: ReadonlySet<string> = new Set(
  Prisma.dmmf.datamodel.models
    .filter((model) =>
      model.fields.some((field) => field.name === 'organizationId'),
    )
    .map((model) => model.name)
    .filter((name) => !LIBRARY_MANAGED_MODELS.has(name)),
);

const WHERE_OPERATIONS = new Set([
  'findUnique',
  'findUniqueOrThrow',
  'findFirst',
  'findFirstOrThrow',
  'findMany',
  'count',
  'aggregate',
  'groupBy',
  'update',
  'updateMany',
  'updateManyAndReturn',
  'delete',
  'deleteMany',
]);

const CREATE_OPERATIONS = new Set([
  'create',
  'createMany',
  'createManyAndReturn',
]);

export function resolveOrganizationScopeMode(
  value: string | undefined,
): OrganizationScopeMode {
  if (value === 'off' || value === 'strict' || value === 'warn') return value;
  return 'strict';
}

type Found = { present: boolean; values: unknown[] };

function collect(node: unknown, found: Found, depth = 0): void {
  if (depth > 12 || node === null || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    for (const item of node) collect(item, found, depth + 1);
    return;
  }
  for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
    if (key === 'organizationId') {
      if (value !== undefined) {
        found.present = true;
        found.values.push(value);
      }
      continue;
    }
    if (key === 'organization' && value !== undefined) {
      found.present = true;
      continue;
    }
    collect(value, found, depth + 1);
  }
}

function filterValues(value: unknown): unknown[] {
  if (value === null) return [];
  if (typeof value === 'string') return [value];
  if (typeof value === 'object') {
    const operators = value as Record<string, unknown>;
    if (typeof operators.equals === 'string') return [operators.equals];
    if (Array.isArray(operators.in)) return operators.in as unknown[];
  }
  return [];
}

function find(node: unknown): Found {
  const found: Found = { present: false, values: [] };
  collect(node, found);
  return found;
}

function foreign(found: Found, organizationId: string | null): unknown[] {
  if (!organizationId) return [];
  return found.values
    .flatMap(filterValues)
    .filter((value) => value !== organizationId);
}

const SHARED_WITH_ALL_ORGANIZATIONS = new Set(['ParameterType']);

export type OrganizationScopeDecision =
  | { kind: 'allow'; args: unknown }
  | { kind: 'violation'; reason: string };

function check(
  model: string,
  operation: string,
  node: unknown,
  organizationId: string | null,
): 'present' | 'missing' | { foreign: string } {
  const found = find(node);
  if (!found.present) return 'missing';
  const others = foreign(found, organizationId);
  if (others.length > 0) {
    return {
      foreign: `${model}.${operation} con organizationId de otra empresa (${others.map(String).join(', ')})`,
    };
  }
  return 'present';
}

function scopedWhere(
  model: string,
  where: unknown,
  organizationId: string,
): Record<string, unknown> {
  const base = (where ?? {}) as Record<string, unknown>;
  if (!SHARED_WITH_ALL_ORGANIZATIONS.has(model)) {
    return { ...base, organizationId };
  }
  const current = base.AND;
  const and: unknown[] = Array.isArray(current)
    ? (current as unknown[])
    : current
      ? [current]
      : [];
  return {
    ...base,
    AND: [...and, { OR: [{ organizationId }, { organizationId: null }] }],
  };
}

export function applyOrganizationScope(
  model: string | undefined,
  operation: string,
  args: unknown,
  organizationId: string | null,
): OrganizationScopeDecision {
  if (!model || !ORGANIZATION_SCOPED_MODELS.has(model)) {
    return { kind: 'allow', args };
  }
  const input = (args ?? {}) as Record<string, unknown>;
  const missing = `${model}.${operation} sin organizationId y sin empresa activa`;

  if (CREATE_OPERATIONS.has(operation)) {
    const rows = Array.isArray(input.data) ? input.data : [input.data];
    for (const row of rows) {
      const result = check(model, operation, row, organizationId);
      if (result === 'missing') {
        return {
          kind: 'violation',
          reason: `${model}.${operation} sin organizationId en los datos`,
        };
      }
      if (result !== 'present') {
        return { kind: 'violation', reason: result.foreign };
      }
    }
    return { kind: 'allow', args };
  }

  if (!WHERE_OPERATIONS.has(operation) && operation !== 'upsert') {
    return { kind: 'allow', args };
  }

  if (operation === 'upsert') {
    const created = check(model, operation, input.create, organizationId);
    if (created === 'missing') {
      return {
        kind: 'violation',
        reason: `${model}.upsert sin organizationId en los datos`,
      };
    }
    if (created !== 'present') {
      return { kind: 'violation', reason: created.foreign };
    }
  }

  const filtered = check(model, operation, input.where, organizationId);
  if (filtered === 'present') return { kind: 'allow', args };
  if (filtered !== 'missing') {
    return { kind: 'violation', reason: filtered.foreign };
  }
  if (!organizationId) return { kind: 'violation', reason: missing };
  return {
    kind: 'allow',
    args: { ...input, where: scopedWhere(model, input.where, organizationId) },
  };
}
