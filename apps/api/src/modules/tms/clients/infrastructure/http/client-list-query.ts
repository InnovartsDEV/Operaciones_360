import { BadRequestException } from '@nestjs/common';
import {
  isClientCarteraValue,
  isClientStatusFilter,
  type ClientCarteraValue,
  type ClientStatusFilter,
} from '../../domain/entities/client-list-filter.entity';

function splitValues(raw?: string): string[] {
  if (!raw) return [];
  return raw
    .split(',')
    .map((value) => value.trim())
    .filter((value) => value.length > 0);
}

export function parseCarteraFilter(
  raw?: string,
): ClientCarteraValue[] | undefined {
  const values = splitValues(raw);
  if (values.length === 0) return undefined;
  const result: ClientCarteraValue[] = [];
  for (const value of values) {
    if (!isClientCarteraValue(value)) {
      throw new BadRequestException(
        `Valor de filtro de cartera inválido: "${value}".`,
      );
    }
    if (!result.includes(value)) result.push(value);
  }
  return result.length > 0 ? result : undefined;
}

export function parseStatusFilter(
  raw?: string,
): ClientStatusFilter[] | undefined {
  const values = splitValues(raw);
  if (values.length === 0) return undefined;
  const result: ClientStatusFilter[] = [];
  for (const value of values) {
    if (!isClientStatusFilter(value)) {
      throw new BadRequestException(
        `Valor de filtro de estado inválido: "${value}".`,
      );
    }
    if (!result.includes(value)) result.push(value);
  }
  return result.length > 0 ? result : undefined;
}

export function parseSiesaVerifiedFilter(raw?: string): boolean | undefined {
  if (raw === undefined || raw === '') return undefined;
  if (raw === 'true') return true;
  if (raw === 'false') return false;
  throw new BadRequestException(
    `Valor de filtro de verificación SIESA inválido: "${raw}".`,
  );
}
