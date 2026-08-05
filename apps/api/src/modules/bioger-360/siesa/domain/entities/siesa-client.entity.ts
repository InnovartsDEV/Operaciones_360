// Fila real devuelta por la consulta "TerceroCliente" de Siesa
// (EjecutarConsulta -> detalle.Table). Nombres de campo confirmados contra
// una respuesta real; ajustar aquí y en el mapper de
// application/siesa-clients-sync.service.ts si Siesa agrega/renombra campos.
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

// Envelope genérico de todo lo que devuelve el endpoint "EjecutarConsulta" de
// Siesa: codigo/mensaje son el status propio de Siesa (puede venir HTTP 200
// con codigo !== 0 señalando un error de negocio, ej. descripcion inválida).
export interface SiesaQueryResponse<T> {
  codigo: number;
  mensaje: string;
  detalle: { Table: T[] };
}
