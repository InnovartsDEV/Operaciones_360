import { Injectable } from '@nestjs/common';
import { Workbook } from 'exceljs';
import type { DisposalTripExportRow } from '../../domain/entities/disposal-trip-export-row';
import type { DisposalTripExportRendererPort } from '../../domain/ports/disposal-trip-export-renderer.port';

const SHEET_NAME = 'Pesaje';
const WEIGHT_FORMAT = '#,##0.00';
const INTEGER_FORMAT = '0';

interface ExportColumn {
  key: keyof DisposalTripExportRow;
  width: number;
  numeric?: boolean;
  integer?: boolean;
}

const EXPORT_COLUMNS: ExportColumn[] = [
  { key: 'id_registro', width: 28 },
  { key: 'fecha_entrada', width: 14 },
  { key: 'hora_entrada', width: 14 },
  { key: 'fecha_salida', width: 14 },
  { key: 'hora_salida', width: 14 },
  { key: 'placa', width: 12 },
  { key: 'tipo_vehiculo', width: 18 },
  { key: 'conductor', width: 26 },
  { key: 'cliente', width: 34 },
  { key: 'generador', width: 34 },
  { key: 'direccion', width: 40 },
  { key: 'residuo', width: 28 },
  { key: 'corriente_peligrosidad', width: 24 },
  { key: 'origen', width: 22 },
  { key: 'Manifiesto', width: 18 },
  { key: 'tratamiento', width: 24 },
  { key: 'peso_entrada', width: 16, numeric: true },
  { key: 'peso_salida', width: 16, numeric: true },
  { key: 'peso_neto', width: 16, numeric: true },
  { key: 'tara', width: 16, numeric: true },
  { key: 'metodo_calculo', width: 26 },
  { key: 'observaciones', width: 40 },
  { key: 'consecutivo_manual', width: 20, integer: true },
  { key: 'kg_declarados', width: 16, numeric: true },
  { key: 'fuente_kg_declarados', width: 20 },
  { key: 'peso_neto_asignado', width: 20, numeric: true },
];

@Injectable()
export class ExceljsDisposalTripExportRenderer implements DisposalTripExportRendererPort {
  async render(rows: DisposalTripExportRow[]): Promise<Buffer> {
    const workbook = new Workbook();
    const sheet = workbook.addWorksheet(SHEET_NAME, {
      views: [{ state: 'frozen', ySplit: 1 }],
    });
    sheet.columns = EXPORT_COLUMNS.map((column) => ({
      header: column.key,
      key: column.key,
      width: column.width,
      style: column.numeric
        ? { numFmt: WEIGHT_FORMAT }
        : column.integer
          ? { numFmt: INTEGER_FORMAT }
          : {},
    }));
    sheet.getRow(1).font = { bold: true };

    for (const row of rows) {
      sheet.addRow(EXPORT_COLUMNS.map((column) => row[column.key] ?? null));
    }

    sheet.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: 1, column: EXPORT_COLUMNS.length },
    };

    const data = await workbook.xlsx.writeBuffer();
    return Buffer.from(data);
  }
}
