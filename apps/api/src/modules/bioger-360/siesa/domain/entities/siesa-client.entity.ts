export interface SiesaClientPayload {
  id: string;
  cliente: string;
  ActividadEconomica?: string;
  FechaIngreso?: string;
  contacto?: string;
  telefono?: string;
  email?: string;
  direccion?: string;
  ciudad?: string;
  departamento?: string;
  pais?: string;
  [key: string]: unknown;
}

export interface SiesaQueryResponse<T> {
  codigo: number;
  mensaje: string;
  detalle: { Table: T[] };
}
