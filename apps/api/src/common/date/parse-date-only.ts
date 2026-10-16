import { BadRequestException } from '@nestjs/common';
import { SCHEDULED_SERVICE_INVALID_DATE_MESSAGE } from '@repo/shared';

const DATE_PART_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function parseDateOnly(value: string): Date {
  const datePart = value.slice(0, 10);
  if (!DATE_PART_PATTERN.test(datePart)) {
    throw new BadRequestException(SCHEDULED_SERVICE_INVALID_DATE_MESSAGE);
  }
  const date = new Date(`${datePart}T00:00:00.000Z`);
  if (
    Number.isNaN(date.getTime()) ||
    date.toISOString().slice(0, 10) !== datePart
  ) {
    throw new BadRequestException(SCHEDULED_SERVICE_INVALID_DATE_MESSAGE);
  }
  return date;
}
