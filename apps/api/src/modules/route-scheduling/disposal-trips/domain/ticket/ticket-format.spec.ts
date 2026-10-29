import {
  TICKET_EMPTY_VALUE,
  formatTicketDateTime,
  formatTicketNumber,
  formatTicketQuantity,
  formatTicketWeight,
  joinDistinct,
} from './ticket-format';

describe('ticket-format', () => {
  describe('formatTicketNumber', () => {
    it('groups thousands with a dot', () => {
      expect(formatTicketNumber(77524)).toBe('77.524');
      expect(formatTicketNumber(7)).toBe('7');
      expect(formatTicketNumber(1234567)).toBe('1.234.567');
    });
  });

  describe('formatTicketWeight', () => {
    it('formats whole weights with thousands separator and kg', () => {
      expect(formatTicketWeight(29100)).toBe('29.100 kg');
      expect(formatTicketWeight(980)).toBe('980 kg');
    });

    it('keeps meaningful decimals with a comma', () => {
      expect(formatTicketWeight(12500.5)).toBe('12.500,5 kg');
      expect(formatTicketWeight(12500.25)).toBe('12.500,25 kg');
    });

    it('formats negative values', () => {
      expect(formatTicketWeight(-1500)).toBe('-1.500 kg');
    });

    it('returns the empty marker without a value', () => {
      expect(formatTicketWeight(null)).toBe(TICKET_EMPTY_VALUE);
      expect(formatTicketWeight(undefined)).toBe(TICKET_EMPTY_VALUE);
      expect(formatTicketWeight(Number.NaN)).toBe(TICKET_EMPTY_VALUE);
    });
  });

  describe('formatTicketQuantity', () => {
    it('appends the unit when present', () => {
      expect(formatTicketQuantity(9999, 'kg')).toBe('9.999 kg');
      expect(formatTicketQuantity(12.5, null)).toBe('12,5');
    });
  });

  describe('formatTicketDateTime', () => {
    it('renders Colombia time with a 12-hour clock', () => {
      expect(formatTicketDateTime(new Date('2026-08-24T20:04:27.000Z'))).toBe(
        '24/08/2026 03:04:27 p. m.',
      );
      expect(formatTicketDateTime(new Date('2026-10-08T15:17:05.000Z'))).toBe(
        '08/10/2026 10:17:05 a. m.',
      );
    });

    it('renders midnight and noon as 12', () => {
      expect(formatTicketDateTime(new Date('2026-10-08T05:00:00.000Z'))).toBe(
        '08/10/2026 12:00:00 a. m.',
      );
      expect(formatTicketDateTime(new Date('2026-10-08T17:00:00.000Z'))).toBe(
        '08/10/2026 12:00:00 p. m.',
      );
    });

    it('returns the empty marker without a date', () => {
      expect(formatTicketDateTime(null)).toBe(TICKET_EMPTY_VALUE);
    });
  });

  describe('joinDistinct', () => {
    it('keeps distinct non-empty values in order', () => {
      expect(joinDistinct(['A', ' B ', 'A', null, '', undefined])).toBe('A, B');
    });

    it('falls back when nothing is left', () => {
      expect(joinDistinct([null, ''])).toBe(TICKET_EMPTY_VALUE);
      expect(joinDistinct([], 'SIN NOMBRE')).toBe('SIN NOMBRE');
    });
  });
});
