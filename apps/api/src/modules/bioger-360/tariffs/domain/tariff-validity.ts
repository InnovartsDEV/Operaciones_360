export function isTariffExpired(
  expiresAt: Date | null | undefined,
  today: Date,
): boolean {
  return !!expiresAt && expiresAt.getTime() < today.getTime();
}

export function resolveTarifaStatus<S extends string>(
  status: S,
  expiresAt: Date | null | undefined,
  today: Date,
): S | 'VENCIDA' {
  return status === 'ACTIVA' && isTariffExpired(expiresAt, today)
    ? 'VENCIDA'
    : status;
}

export function isClientTariffInRange(
  row: { validFrom: Date | null; validUntil: Date | null },
  today: Date,
): boolean {
  if (row.validFrom && row.validFrom.getTime() > today.getTime()) return false;
  if (row.validUntil && row.validUntil.getTime() < today.getTime())
    return false;
  return true;
}
