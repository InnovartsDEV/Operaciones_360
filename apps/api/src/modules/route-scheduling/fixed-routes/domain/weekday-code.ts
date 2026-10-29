import { WEEKDAY_CODES, type WeekdayCode } from '@repo/shared';

export function weekdayCodeFor(date: Date): WeekdayCode {
  return WEEKDAY_CODES[(date.getUTCDay() + 6) % 7];
}
