import { Prisma } from '@prisma/client';

export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`);
}

/**
 * Condición de búsqueda "contiene" insensible a acentos y mayúsculas.
 * También compara la variante sin espacios ni guiones para que placas,
 * documentos y UUIDs se encuentren aunque el usuario los escriba con separadores.
 */
export function searchCondition(
  columns: Prisma.Sql[],
  needle: string,
): Prisma.Sql | null {
  const normalized = needle.trim();
  if (!normalized || columns.length === 0) return null;
  const pattern = `%${escapeLike(normalized)}%`;
  const compact = `%${escapeLike(normalized.replace(/[\s-]+/g, ''))}%`;
  const matches = columns.map(
    (column) =>
      Prisma.sql`(f_unaccent(${column}) ILIKE ${pattern} OR replace(replace(f_unaccent(${column}), ' ', ''), '-', '') ILIKE ${compact})`,
  );
  return Prisma.sql`(${Prisma.join(matches, ' OR ')})`;
}
