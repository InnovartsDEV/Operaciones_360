export const SIESA_HTTP_CLIENT = Symbol('SIESA_HTTP_CLIENT');

export interface SiesaConnectionTarget {
  baseUrl: string;
  timeoutMs: number;
  conniKey: string;
  conniToken: string;
}

export interface SiesaRequestConfig {
  connection: SiesaConnectionTarget;
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  url: string;
  params?: Record<string, unknown>;
  data?: unknown;
}

export interface SiesaHttpClientPort {
  request<T>(config: SiesaRequestConfig): Promise<T[]>;
}
