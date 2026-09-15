import {
  documentNumberError,
  isValidCedula,
  isValidClientDocument,
  isValidNit,
  normalizeDocumentNumber,
} from '@repo/shared';

describe('isValidNit', () => {
  it('accepts a NIT with any check digit, dotted or not', () => {
    expect(isValidNit('890.903.938-8')).toBe(true);
    expect(isValidNit('890903938-8')).toBe(true);
    expect(isValidNit('890.903.938-3')).toBe(true);
    expect(isValidNit('104.364.123-2')).toBe(true);
  });

  it('accepts a NIT without a check digit', () => {
    expect(isValidNit('890903938')).toBe(true);
  });

  it('rejects non-numeric input and lengths outside 8 to 10 digits', () => {
    expect(isValidNit('abc123')).toBe(false);
    expect(isValidNit('1234567')).toBe(false);
    expect(isValidNit('12345678901')).toBe(false);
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
  it('returns a message for a NIT that is not 8 to 10 digits', () => {
    expect(documentNumberError('NIT', '1234567')).toBeTruthy();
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

  it('rejects junk input', () => {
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
