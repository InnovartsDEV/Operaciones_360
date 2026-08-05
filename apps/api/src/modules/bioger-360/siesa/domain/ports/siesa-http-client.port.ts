export const SIESA_HTTP_CLIENT = Symbol('SIESA_HTTP_CLIENT');

export interface SiesaRequestConfig {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  url: string;
  params?: Record<string, unknown>;
  data?: unknown;
}

export interface SiesaHttpClientPort {
  // Siesa solo tiene este endpoint genérico (EjecutarConsulta) y siempre
  // responde con el envelope { codigo, mensaje, detalle: { Table } } — el
  // adapter lo desempaqueta y devuelve directamente las filas, y trata
  // codigo !== 0 como error, para que los gateways no tengan que conocer
  // ese formato.
  request<T>(config: SiesaRequestConfig): Promise<T[]>;
}
