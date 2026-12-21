import { HttpStatus } from '@nestjs/common';
import { SiesaIntegrationException } from './siesa-integration.exception';

interface AxiosErrorLike {
  isAxiosError: true;
  code?: string;
  response?: { status: number; data?: unknown };
  message?: string;
}

function isAxiosErrorLike(error: unknown): error is AxiosErrorLike {
  return (
    typeof error === 'object' &&
    error !== null &&
    (error as { isAxiosError?: unknown }).isAxiosError === true
  );
}

export function isSiesaNoRecordsFoundError(error: unknown): boolean {
  if (!isAxiosErrorLike(error) || !error.response) return false;
  const detalle = extractSiesaMessage(error.response.data);
  return (
    typeof detalle === 'string' &&
    detalle.toLowerCase().includes('no se encontraron registros')
  );
}

function extractSiesaMessage(data: unknown): string | null {
  if (typeof data !== 'object' || data === null) return null;
  const body = data as { mensaje?: unknown; detalle?: unknown };
  const parts = [body.mensaje, body.detalle].filter(
    (value): value is string =>
      typeof value === 'string' && value.trim().length > 0,
  );
  return parts.length > 0 ? parts.join(': ') : null;
}

export function mapSiesaError(error: unknown): SiesaIntegrationException {
  if (error instanceof SiesaIntegrationException) {
    return error;
  }

  if (!isAxiosErrorLike(error)) {
    return new SiesaIntegrationException(
      error instanceof Error
        ? error.message
        : 'Error desconocido al comunicarse con Siesa',
    );
  }

  if (!error.response) {
    if (error.code === 'ECONNABORTED') {
      return new SiesaIntegrationException(
        'Tiempo de espera agotado al comunicarse con Siesa',
        HttpStatus.GATEWAY_TIMEOUT,
      );
    }
    return new SiesaIntegrationException(
      'No se pudo establecer conexión con Siesa',
      HttpStatus.SERVICE_UNAVAILABLE,
    );
  }

  const { status, data } = error.response;

  if (status >= 500) {
    return new SiesaIntegrationException(
      'Siesa reportó un error interno',
      HttpStatus.BAD_GATEWAY,
      data,
    );
  }
  if (status === 401 || status === 403) {
    return new SiesaIntegrationException(
      'Siesa rechazó las credenciales configuradas (revisar SIESA_API_KEY)',
      HttpStatus.BAD_GATEWAY,
      data,
    );
  }
  if (status === 404) {
    return new SiesaIntegrationException(
      'Endpoint de Siesa no encontrado (revisa la URL de consultas en Integraciones → Siesa; debe incluir /EjecutarConsulta)',
      HttpStatus.BAD_GATEWAY,
      data,
    );
  }
  const siesaMessage = extractSiesaMessage(data);
  return new SiesaIntegrationException(
    siesaMessage
      ? `Siesa respondió con error: ${siesaMessage}`
      : `Siesa respondió con estado ${status}`,
    HttpStatus.BAD_GATEWAY,
    data,
  );
}
