import type { HttpService } from '@nestjs/axios';
import { SiesaHttpClientAdapter } from './siesa-http-client.adapter';
import type { SiesaAuthStrategyPort } from '../../domain/ports/siesa-auth-strategy.port';

function makeAdapter(request: jest.Mock) {
  const httpService = {
    axiosRef: {
      request,
      interceptors: { request: { use: jest.fn() } },
    },
  } as unknown as HttpService;
  const authStrategy: SiesaAuthStrategyPort = {
    getAuthHeaders: jest.fn().mockResolvedValue({}),
  };
  return new SiesaHttpClientAdapter(httpService, authStrategy);
}

const connection = {
  baseUrl: 'http://siesa.local/EjecutarConsulta',
  timeoutMs: 60000,
  conniKey: 'key',
  conniToken: 'token',
};

describe('SiesaHttpClientAdapter', () => {
  it('unwraps detalle.Table when codigo is 0', async () => {
    const request = jest.fn().mockResolvedValue({
      data: {
        codigo: 0,
        mensaje: 'transacción exitosa',
        detalle: { Table: [{ id: '1' }] },
      },
    });
    const adapter = makeAdapter(request);

    const result = await adapter.request({
      connection,
      method: 'GET',
      url: '',
    });

    expect(result).toEqual([{ id: '1' }]);
  });

  it('returns an empty array when detalle.Table is missing', async () => {
    const request = jest.fn().mockResolvedValue({
      data: { codigo: 0, mensaje: 'ok', detalle: {} },
    });
    const adapter = makeAdapter(request);

    const result = await adapter.request({
      connection,
      method: 'GET',
      url: '',
    });

    expect(result).toEqual([]);
  });

  it('throws a SiesaIntegrationException when codigo is not 0', async () => {
    const request = jest.fn().mockResolvedValue({
      data: {
        codigo: 1,
        mensaje: 'descripcion inválida',
        detalle: { Table: [] },
      },
    });
    const adapter = makeAdapter(request);

    await expect(
      adapter.request({ connection, method: 'GET', url: '' }),
    ).rejects.toMatchObject({ message: 'descripcion inválida' });
  });

  it('returns an empty array when Siesa reports "no se encontraron registros" via a non-2xx response', async () => {
    const request = jest.fn().mockRejectedValue({
      isAxiosError: true,
      response: {
        status: 400,
        data: {
          codigo: 1,
          mensaje: 'Error',
          detalle: 'No se encontraron registros, por favor verifique.',
        },
      },
    });
    const adapter = makeAdapter(request);

    const result = await adapter.request({
      connection,
      method: 'GET',
      url: '',
    });

    expect(result).toEqual([]);
  });
});
