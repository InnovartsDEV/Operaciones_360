export interface DisposalTripExportRow {
  id_registro: string;
  fecha_entrada: string;
  hora_entrada: string;
  fecha_salida: string;
  hora_salida: string;
  placa: string;
  tipo_vehiculo: string;
  conductor: string;
  cliente: string;
  generador: string;
  residuo: string;
  corriente: string;
  Manifiesto: string;
  tratamiento: string;
  peso_entrada: number | null;
  peso_salida: number | null;
  peso_neto: number | null;
  observaciones: string;
  consecutivo_manual: number | null;
}
