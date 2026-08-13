export interface SiesaAccountStatementRow {
  factura: string;
  NumeroFactura: number;
  fecha: string;
  fechavcto: string;
  diasvencidos: number;
  saldo: number;
  [key: string]: unknown;
}
