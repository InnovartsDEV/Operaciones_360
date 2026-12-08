import type { SiesaAccountStatementRow } from './entities/siesa-account-statement.entity';

function toNumber(value: unknown): number {
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function hasOverdueBalance(rows: SiesaAccountStatementRow[]): boolean {
  return rows.some(
    (row) => toNumber(row.saldo) > 0 && toNumber(row.diasvencidos) > 0,
  );
}
