import { Workbook } from 'exceljs';
import type { DisposalTripExportRow } from '../../domain/entities/disposal-trip-export-row';
import { ExceljsDisposalTripExportRenderer } from './exceljs-disposal-trip-export.renderer';

const HEADERS = [
  'id_registro',
  'fecha_entrada',
  'hora_entrada',
  'fecha_salida',
  'hora_salida',
  'placa',
  'tipo_vehiculo',
  'conductor',
  'cliente',
  'generador',
  'direccion',
  'residuo',
  'corriente_peligrosidad',
  'origen',
  'Manifiesto',
  'tratamiento',
  'peso_entrada',
  'peso_salida',
  'peso_neto',
  'tara',
  'metodo_calculo',
  'observaciones',
  'consecutivo_manual',
  'kg_declarados',
  'fuente_kg_declarados',
  'peso_neto_asignado',
];

function makeRow(
  overrides: Partial<DisposalTripExportRow> = {},
): DisposalTripExportRow {
  return {
    id_registro: 'e-1',
    fecha_entrada: '24/08/2026',
    hora_entrada: '15:04:27',
    fecha_salida: '24/08/2026',
    hora_salida: '23:54:09',
    placa: 'TMV690',
    tipo_vehiculo: 'Volqueta',
    conductor: 'Carlos Ramírez',
    cliente: 'Servicios Industriales SAS',
    generador: 'DISTRISERVICES SA',
    residuo: 'Hormigón',
    direccion: 'Calle 1 # 2-3',
    corriente_peligrosidad: 'Y8.7',
    origen: 'Obra',
    Manifiesto: 'MAN-1',
    tratamiento: 'Relleno',
    peso_entrada: 29100,
    peso_salida: 10970.5,
    peso_neto: 18129.5,
    tara: null,
    kg_declarados: 4000,
    fuente_kg_declarados: 'Conductor',
    peso_neto_asignado: 18129.5,
    metodo_calculo: 'Entrada – salida',
    observaciones: 'Sin novedad',
    consecutivo_manual: 12,
    ...overrides,
  };
}

async function loadSheet(buffer: Buffer) {
  const workbook = new Workbook();
  await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
  return workbook;
}

describe('ExceljsDisposalTripExportRenderer', () => {
  const renderer = new ExceljsDisposalTripExportRenderer();

  it('writes the Pesaje sheet with the 23 headers in order', async () => {
    const workbook = await loadSheet(await renderer.render([makeRow()]));

    expect(workbook.worksheets).toHaveLength(1);
    const sheet = workbook.getWorksheet('Pesaje')!;
    expect(sheet).toBeDefined();
    const headerValues = HEADERS.map(
      (_, index) => sheet.getRow(1).getCell(index + 1).value,
    );
    expect(headerValues).toEqual(HEADERS);
    expect(sheet.getRow(1).getCell(1).font?.bold).toBe(true);
    expect(sheet.getRow(1).getCell(23).font?.bold).toBe(true);
  });

  it('freezes the header row and filters every column', async () => {
    const workbook = await loadSheet(await renderer.render([makeRow()]));
    const sheet = workbook.getWorksheet('Pesaje')!;

    expect(sheet.views[0]).toMatchObject({ state: 'frozen', ySplit: 1 });
    expect(sheet.autoFilter).toBe('A1:Z1');
  });

  it('writes the manual consecutive as an integer cell and leaves it empty when absent', async () => {
    const workbook = await loadSheet(
      await renderer.render([
        makeRow({ consecutivo_manual: 12 }),
        makeRow({ consecutivo_manual: null }),
      ]),
    );
    const sheet = workbook.getWorksheet('Pesaje')!;

    expect(sheet.getRow(2).getCell(23).value).toBe(12);
    expect(sheet.getRow(2).getCell(23).numFmt).toBe('0');
    expect(sheet.getRow(3).getCell(23).value).toBeNull();
  });

  it('writes weights as numeric cells with the thousands format', async () => {
    const workbook = await loadSheet(await renderer.render([makeRow()]));
    const row = workbook.getWorksheet('Pesaje')!.getRow(2);

    for (const [column, value] of [
      [17, 29100],
      [18, 10970.5],
      [19, 18129.5],
    ] as const) {
      expect(row.getCell(column).value).toBe(value);
      expect(row.getCell(column).numFmt).toBe('#,##0.00');
    }
    expect(row.getCell(1).value).toBe('e-1');
    expect(row.getCell(15).value).toBe('MAN-1');
    expect(row.getCell(22).value).toBe('Sin novedad');
  });

  it('leaves null weights empty', async () => {
    const workbook = await loadSheet(
      await renderer.render([makeRow({ peso_salida: null, peso_neto: null })]),
    );
    const row = workbook.getWorksheet('Pesaje')!.getRow(2);

    expect(row.getCell(17).value).toBe(29100);
    expect(row.getCell(18).value).toBeNull();
    expect(row.getCell(19).value).toBeNull();
  });

  it('produces a valid file with only headers when there are no rows', async () => {
    const buffer = await renderer.render([]);
    const sheet = (await loadSheet(buffer)).getWorksheet('Pesaje')!;

    expect(buffer.subarray(0, 2).toString('latin1')).toBe('PK');
    expect(sheet.actualRowCount).toBe(1);
    expect(sheet.getRow(1).getCell(22).value).toBe('observaciones');
  });
});
