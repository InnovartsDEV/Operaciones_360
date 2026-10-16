export function isTariffExpired(
  expiresAt: Date | null | undefined,
  today: Date,
): boolean {
  return !!expiresAt && expiresAt.getTime() < today.getTime();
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
