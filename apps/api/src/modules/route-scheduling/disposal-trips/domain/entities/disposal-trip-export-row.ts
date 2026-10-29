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
  direccion: string;
  residuo: string;
  corriente_peligrosidad: string;
  origen: string;
  Manifiesto: string;
  tratamiento: string;
  peso_entrada: number | null;
  peso_salida: number | null;
  peso_neto: number | null;
  tara: number | null;
  kg_declarados: number | null;
  fuente_kg_declarados: string;
  peso_neto_asignado: number | null;
  metodo_calculo: string;
  observaciones: string;
  consecutivo_manual: number | null;
}
