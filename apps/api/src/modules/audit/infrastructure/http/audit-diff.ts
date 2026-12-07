export const REDACTED_KEYS = new Set([
  'password',
  'newPassword',
  'currentPassword',
  'token',
  'secret',
  'conniKey',
  'conniToken',
  'apiKey',
  'aesKey',
  'aesIv',
]);

export const IGNORED_KEYS = new Set([
  'id',
  'createdAt',
  'updatedAt',
  'organizationId',
]);

export type AuditChange = { from: unknown; to: unknown };

export function redact(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redact);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>).map(([key, item]) =>
      REDACTED_KEYS.has(key) ? [key, '[redacted]'] : [key, redact(item)],
    ),
  );
}

export function normalize(value: unknown): unknown {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return value.toISOString();
  if (typeof value !== 'object') return value;

  const decimalLike = value as { toNumber?: () => number };
  if (typeof decimalLike.toNumber === 'function') return decimalLike.toNumber();
  if (Array.isArray(value)) return value.map(normalize);

  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>).map(([key, item]) => [
      key,
      normalize(item),
    ]),
  );
}

export function isPlainRecord(
  value: unknown,
): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

export function diffEntities(
  before: Record<string, unknown>,
  after: Record<string, unknown>,
): Record<string, AuditChange> {
  const changes: Record<string, AuditChange> = {};

  for (const key of Object.keys(after)) {
    if (IGNORED_KEYS.has(key) || !(key in before)) continue;

    const from = normalize(before[key]);
    const to = normalize(after[key]);
    if (JSON.stringify(from) === JSON.stringify(to)) continue;

    changes[key] = REDACTED_KEYS.has(key)
      ? { from: '[redacted]', to: '[redacted]' }
      : { from, to };
  }

  return changes;
}

const PROFILE_KEYS_TO_SKIP = new Set([
  'id',
  'clientId',
  'itemTypeId',
  'orderId',
  'createdAt',
  'updatedAt',
]);

export function flattenWasteProfile(
  row: Record<string, unknown>,
): Record<string, unknown> {
  const { wasteProfile, ...rest } = row;
  if (!isPlainRecord(wasteProfile)) return rest;
  const extra = Object.fromEntries(
    Object.entries(wasteProfile).filter(
      ([key]) => !PROFILE_KEYS_TO_SKIP.has(key) && !(key in rest),
    ),
  );
  return { ...rest, ...extra };
}

export function flattenTariff(
  row: Record<string, unknown>,
): Record<string, unknown> {
  const {
    basis,
    itemTypeId,
    measurementUnitId,
    vehicleTypeId,
    wasteDimension,
    ...rest
  } = row;
  if (basis === 'VEHICLE_TYPE') return { ...rest, vehicleTypeId };
  const treatment = isPlainRecord(wasteDimension)
    ? wasteDimension.treatmentId
    : null;
  return {
    ...rest,
    wasteTypeId: itemTypeId,
    tratamientoId: treatment ?? null,
    measurementUnitId,
  };
}
