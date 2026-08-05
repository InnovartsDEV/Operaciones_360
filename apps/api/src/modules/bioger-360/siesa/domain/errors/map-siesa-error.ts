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
      'Endpoint de Siesa no encontrado (revisar SIESA_*_ENDPOINT)',
      HttpStatus.BAD_GATEWAY,
      data,
    );
  }
  return new SiesaIntegrationException(
    `Siesa respondió con estado ${status}`,
    HttpStatus.BAD_GATEWAY,
    data,
  );
}
