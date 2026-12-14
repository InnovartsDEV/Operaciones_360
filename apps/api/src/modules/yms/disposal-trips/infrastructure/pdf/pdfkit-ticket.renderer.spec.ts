import type { TicketData } from '../../domain/ticket/ticket-data';
import { PdfkitTicketRenderer } from './pdfkit-ticket.renderer';

function makeData(overrides: Partial<TicketData> = {}): TicketData {
  return {
    header: {
      titleLines: [
        'EMPRESA DE PRUEBA S.A.S.',
        'NIT 900.000.000-0',
        'PLANTA DE PRUEBA',
      ],
      detailLines: ['Calle 1 # 2-3', 'Tel : 300 000 0000'],
    },
    stage: 'exit',
    ticketNumber: '77.524',
    client: 'SERVICIOS INDUSTRIALES Y ASESORIAS AMBIENTALES SASSEIAMB SAS',
    nit: '900871616',
    generator: 'DISTRISERVICES SA',
    plate: 'TMV690',
    firstWeightAt: '24/08/2026 03:04:27 p. m.',
    secondWeightAtLabel: 'Fecha Peso 2',
    secondWeightAt: '24/08/2026 03:54:27 p. m.',
    firstWeight: '29.100 kg',
    secondWeightLabel: 'Peso 2',
    secondWeight: '10.970 kg',
    netWeight: '18.130 kg',
    netWeightMethod: 'Entrada – salida',
    allocation: 'PÉTREOS · DISTRISERVICES SA: 18.130 kg',
    vehicleType: 'Volqueta',
    capacity: '99.999 kg',
    driver: 'SIN NOMBRE',
    product: 'PÉTREOS: HORMIGÓN, ARENAS, GRAVAS',
    entryType: 'Ruta fija',
    origin: '—',
    destination: '—',
    note: '—',
    verificationUrl: 'https://app.bioger.test/portal/pesajes/trip-1',
    ...overrides,
  };
}

describe('PdfkitTicketRenderer', () => {
  const renderer = new PdfkitTicketRenderer();

  it('produces a non-empty PDF document', async () => {
    const pdf = await renderer.render(makeData());

    expect(pdf.length).toBeGreaterThan(1000);
    expect(pdf.subarray(0, 5).toString('latin1')).toBe('%PDF-');
    expect(pdf.subarray(-6).toString('latin1')).toContain('%%EOF');
  });

  it('renders the partial ticket of the entry stage', async () => {
    const pdf = await renderer.render(
      makeData({
        stage: 'entry',
        secondWeightAtLabel: 'Fecha Peso 2',
        secondWeightAt: '—',
        secondWeightLabel: 'Peso 2',
        secondWeight: '—',
        netWeight: '—',
        netWeightMethod: 'Entrada – salida',
      }),
    );

    expect(pdf.subarray(0, 5).toString('latin1')).toBe('%PDF-');
  });

  it('grows the page with long multi-value content', async () => {
    const short = await renderer.render(makeData());
    const long = await renderer.render(
      makeData({ product: 'RESIDUO LARGO '.repeat(60) }),
    );

    expect(long.length).toBeGreaterThan(short.length);
  });
});
