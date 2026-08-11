export const SIESA_HTTP_CLIENT = Symbol('SIESA_HTTP_CLIENT');

export interface SiesaRequestConfig {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  url: string;
  params?: Record<string, unknown>;
  data?: unknown;
}

export interface SiesaHttpClientPort {
  request<T>(config: SiesaRequestConfig): Promise<T[]>;
}
