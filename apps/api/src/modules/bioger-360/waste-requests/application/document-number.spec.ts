import {
  documentNumberError,
  formatNit,
  formatStoredNit,
  isValidCedula,
  isValidClientDocument,
  isValidNit,
  nitVerificationDigit,
  normalizeDocumentNumber,
} from '@repo/shared';

describe('formatStoredNit', () => {
  it('restores the check digit dropped when the NIT was persisted', () => {
    expect(formatStoredNit('890903938')).toBe('890.903.938-8');
    expect(formatStoredNit('900555777')).toBe('900.555.777-0');
  });

  it('keeps a 10-digit base whole instead of reading its last digit as the DV', () => {
    expect(formatStoredNit('1000296258')).toBe(
      `1.000.296.258-${nitVerificationDigit('1000296258')}`,
    );
  });

  it('leaves a value that already carries its check digit untouched', () => {
    expect(formatStoredNit('890.903.938-8')).toBe('890.903.938-8');
    expect(formatStoredNit('890903938-8')).toBe('890.903.938-8');
  });

  it('passes through anything that is not a storable NIT base', () => {
    expect(formatStoredNit('TESTPORTAL001')).toBe('TESTPORTAL001');
    expect(formatStoredNit('803')).toBe('803');
  });

  it('survives the persist round trip that used to break the form', () => {
    const typed = '900.555.777-0';
    expect(documentNumberError('NIT', typed)).toBeNull();
    const stored = normalizeDocumentNumber(typed);
    expect(documentNumberError('NIT', stored)).toBeTruthy();
    expect(documentNumberError('NIT', formatStoredNit(stored))).toBeNull();
  });
});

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

  it('requires exactly 7 digits for cedula de extranjeria', () => {
    expect(documentNumberError('CE', '1234567')).toBeNull();
    expect(documentNumberError('CE', '123456')).toBeTruthy();
    expect(documentNumberError('CE', '12345678')).toBeTruthy();
    expect(documentNumberError('CE', 'AB12345')).toBeTruthy();
  });

  it('requires the AA0000000 format for a passport', () => {
    expect(documentNumberError('PP', 'AB1234567')).toBeNull();
    expect(documentNumberError('PP', 'ab1234567')).toBeNull();
    expect(documentNumberError('PP', 'A1234567')).toBeTruthy();
    expect(documentNumberError('PP', 'ABC1234567')).toBeTruthy();
    expect(documentNumberError('PP', 'AB123456')).toBeTruthy();
    expect(documentNumberError('PP', '123456789')).toBeTruthy();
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
