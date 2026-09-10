import {
  documentNumberError,
  formatNit,
  isValidCedula,
  isValidClientDocument,
  isValidNit,
  nitVerificationDigit,
  normalizeDocumentNumber,
} from '@repo/shared';

describe('nitVerificationDigit', () => {
  it('matches the check digit of real Colombian NITs', () => {
    expect(nitVerificationDigit('890903938')).toBe(8);
    expect(nitVerificationDigit('899999068')).toBe(1);
    expect(nitVerificationDigit('900123456')).toBe(8);
  });
});

describe('isValidNit', () => {
  it('accepts a NIT with a correct check digit, dotted or not', () => {
    expect(isValidNit('890.903.938-8')).toBe(true);
    expect(isValidNit('890903938-8')).toBe(true);
  });

  it('rejects a wrong check digit', () => {
    expect(isValidNit('890.903.938-3')).toBe(false);
  });

  it('rejects a NIT without a check digit', () => {
    expect(isValidNit('890903938')).toBe(false);
  });

  it('rejects non-numeric input', () => {
    expect(isValidNit('abc123')).toBe(false);
  });
});

describe('formatNit', () => {
  it('formats bare digits and appends the computed check digit', () => {
    expect(formatNit('900123456')).toBe('900.123.456-8');
  });

  it('keeps a check digit the user already typed', () => {
    expect(formatNit('900123456-3')).toBe('900.123.456-3');
  });

  it('treats a 10th bare digit as the check digit, not part of the base', () => {
    expect(formatNit('9001234563')).toBe('900.123.456-3');
  });

  it('returns the input untouched when it is not NIT-shaped', () => {
    expect(formatNit('abc')).toBe('abc');
  });
});

describe('isValidCedula', () => {
  it('accepts 6 to 10 digits', () => {
    expect(isValidCedula('1001015098')).toBe(true);
    expect(isValidCedula('123456')).toBe(true);
  });

  it('rejects anything shorter, longer or non-numeric', () => {
    expect(isValidCedula('12345')).toBe(false);
    expect(isValidCedula('12345678901')).toBe(false);
    expect(isValidCedula('1234a6')).toBe(false);
  });
});

describe('documentNumberError', () => {
  it('returns a message for an invalid NIT', () => {
    expect(documentNumberError('NIT', '890.903.938-3')).toBeTruthy();
  });

  it('returns null for a valid NIT and a valid cedula', () => {
    expect(documentNumberError('NIT', '890.903.938-8')).toBeNull();
    expect(documentNumberError('CC', '1001015098')).toBeNull();
  });

  it('stays permissive for unknown org-defined document types', () => {
    expect(documentNumberError('CUSTOM', 'whatever')).toBeNull();
  });

  it('leaves empty values to the required-field rule', () => {
    expect(documentNumberError('NIT', '')).toBeNull();
    expect(documentNumberError(null, '123')).toBeNull();
  });
});

describe('isValidClientDocument', () => {
  it('accepts either a valid NIT or a valid cedula', () => {
    expect(isValidClientDocument('890.903.938-8')).toBe(true);
    expect(isValidClientDocument('1001015098')).toBe(true);
  });

  it('rejects a NIT with a wrong check digit and junk input', () => {
    expect(isValidClientDocument('890.903.938-3')).toBe(false);
    expect(isValidClientDocument('abc123')).toBe(false);
    expect(isValidClientDocument('')).toBe(false);
  });
});

describe('normalizeDocumentNumber', () => {
  it('reduces a formatted NIT to the bare digits used as lookup key', () => {
    expect(normalizeDocumentNumber('890.903.938-8')).toBe('890903938');
    expect(normalizeDocumentNumber('1001015098')).toBe('1001015098');
  });
});
