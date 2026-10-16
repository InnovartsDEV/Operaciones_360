import { Prisma } from '@prisma/client';
import { isInvalidUuidError } from './prisma-exception.filter';

function knownError(code: string, message: string, meta?: object) {
  return new Prisma.PrismaClientKnownRequestError(message, {
    code,
    clientVersion: 'test',
    meta: meta as Record<string, unknown>,
  });
}

describe('isInvalidUuidError', () => {
  it('detects an invalid uuid reported by the pg driver adapter', () => {
    const error = knownError('P2007', 'Invalid input value', {
      driverAdapterError: {
        cause: {
          originalCode: '22P02',
          originalMessage: 'invalid input syntax for type uuid: "abc"',
        },
      },
    });
    expect(isInvalidUuidError(error)).toBe(true);
  });

  it('detects an invalid uuid reported by the query engine', () => {
    const error = knownError(
      'P2023',
      'Inconsistent column data: Error creating UUID, invalid character',
    );
    expect(isInvalidUuidError(error)).toBe(true);
  });

  it('ignores invalid input values that are not uuids', () => {
    const error = knownError('P2007', 'Invalid input value', {
      driverAdapterError: {
        cause: {
          originalCode: '22P02',
          originalMessage: 'invalid input syntax for type integer: "x"',
        },
      },
    });
    expect(isInvalidUuidError(error)).toBe(false);
  });

  it('ignores other prisma errors', () => {
    expect(isInvalidUuidError(knownError('P2002', 'Unique constraint'))).toBe(
      false,
    );
  });
});
