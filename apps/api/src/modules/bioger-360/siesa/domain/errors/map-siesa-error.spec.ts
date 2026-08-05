import { HttpStatus } from '@nestjs/common';
import { mapSiesaError } from './map-siesa-error';
import { SiesaIntegrationException } from './siesa-integration.exception';

describe('mapSiesaError', () => {
  it('passes an already-mapped SiesaIntegrationException through unchanged', () => {
    const original = new SiesaIntegrationException(
      'no configurado',
      HttpStatus.SERVICE_UNAVAILABLE,
    );
    expect(mapSiesaError(original)).toBe(original);
  });

  it('maps a non-axios error to a generic exception', () => {
    const result = mapSiesaError(new Error('boom'));
    expect(result).toBeInstanceOf(SiesaIntegrationException);
    expect(result.getStatus()).toBe(HttpStatus.BAD_GATEWAY);
    expect(result.message).toBe('boom');
  });

  it('maps a timeout (ECONNABORTED) to 504', () => {
    const result = mapSiesaError({
      isAxiosError: true,
      code: 'ECONNABORTED',
    });
    expect(result.getStatus()).toBe(HttpStatus.GATEWAY_TIMEOUT);
  });

  it('maps a network error with no response to 503', () => {
    const result = mapSiesaError({
      isAxiosError: true,
      code: 'ECONNREFUSED',
    });
    expect(result.getStatus()).toBe(HttpStatus.SERVICE_UNAVAILABLE);
  });

  it('maps a 5xx response from Siesa to 502', () => {
    const result = mapSiesaError({
      isAxiosError: true,
      response: { status: 500 },
    });
    expect(result.getStatus()).toBe(HttpStatus.BAD_GATEWAY);
  });

  it('maps a 401 response to 502 with a credentials hint', () => {
    const result = mapSiesaError({
      isAxiosError: true,
      response: { status: 401 },
    });
    expect(result.getStatus()).toBe(HttpStatus.BAD_GATEWAY);
    expect(result.message).toMatch(/credenciales/i);
  });

  it('maps a 404 response to 502 with an endpoint hint', () => {
    const result = mapSiesaError({
      isAxiosError: true,
      response: { status: 404 },
    });
    expect(result.getStatus()).toBe(HttpStatus.BAD_GATEWAY);
    expect(result.message).toMatch(/endpoint/i);
  });

  it('maps any other 4xx response to 502', () => {
    const result = mapSiesaError({
      isAxiosError: true,
      response: { status: 422, data: { detail: 'invalid' } },
    });
    expect(result.getStatus()).toBe(HttpStatus.BAD_GATEWAY);
  });
});
