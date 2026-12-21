import { inflateSync } from 'node:zlib';
import { DEFAULT_TICKET_FIELDS, DEFAULT_TICKET_SETTINGS } from '@repo/shared';
import type { TicketData } from '../../domain/ticket/ticket-data';
import { PdfkitTicketRenderer } from './pdfkit-ticket.renderer';

const PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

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
    logo: null,
    fields: { ...DEFAULT_TICKET_FIELDS },
    texts: { ...DEFAULT_TICKET_SETTINGS.texts },
    wasteEnabled: true,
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
    netWeightMethod: 'Entrada - salida',
    allocation: 'PÉTREOS · DISTRISERVICES SA: 18.130 kg',
    vehicleType: 'Volqueta',
    capacity: '99.999 kg',
    driver: 'SIN NOMBRE',
    product: 'PÉTREOS: HORMIGON, ARENAS, GRAVAS',
    entryType: 'Ruta fija',
    origin: '-',
    destination: '-',
    note: '-',
    verificationUrl: 'https://app.bioger.test/portal/pesajes/trip-1',
    ...overrides,
  };
}

function decodeText(content: string): string {
  const out: string[] = [];
  const token =
    /\[([^\]]*)\]\s*TJ|<([0-9A-Fa-f]+)>\s*Tj|\(((?:\\.|[^\\)])*)\)\s*Tj/g;
  for (const match of content.matchAll(token)) {
    if (match[1]) {
      for (const hex of match[1].matchAll(/<([0-9A-Fa-f]+)>/g)) {
        out.push(Buffer.from(hex[1], 'hex').toString('latin1'));
      }
    } else if (match[2]) {
      out.push(Buffer.from(match[2], 'hex').toString('latin1'));
    } else if (match[3]) {
      out.push(match[3].replace(/\\([()\\])/g, '$1'));
    }
  }
  return out.join('');
}

function pdfText(pdf: Buffer): string {
  const raw = pdf.toString('latin1');
  const chunks: string[] = [];
  let cursor = 0;
  while (cursor < raw.length) {
    const start = raw.indexOf('stream', cursor);
    if (start === -1) break;
    const lineEnd = raw.indexOf('\n', start);
    if (lineEnd === -1) break;
    const end = raw.indexOf('endstream', lineEnd);
    if (end === -1) break;
    let payload = pdf.subarray(lineEnd + 1, end);
    if (payload[payload.length - 1] === 10) {
      payload = payload.subarray(0, payload.length - 1);
    }
    if (payload[payload.length - 1] === 13) {
      payload = payload.subarray(0, payload.length - 1);
    }
    try {
      chunks.push(decodeText(inflateSync(payload).toString('latin1')));
    } catch {
      chunks.push(decodeText(payload.toString('latin1')));
    }
    cursor = end + 'endstream'.length;
  }
  return chunks.join('\n');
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
        secondWeightAt: '-',
        secondWeightLabel: 'Peso 2',
        secondWeight: '-',
        netWeight: '-',
        netWeightMethod: 'Entrada - salida',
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

  it('omits hidden rows from the PDF text', async () => {
    const pdf = await renderer.render(
      makeData({
        fields: {
          ...DEFAULT_TICKET_FIELDS,
          client: false,
          nit: false,
          plate: false,
          note: false,
        },
      }),
    );
    const text = pdfText(pdf);

    expect(text).not.toContain('Cliente:');
    expect(text).not.toContain('NIT:');
    expect(text).not.toContain('Placa:');
    expect(text).not.toContain('Nota:');
    expect(text).toContain('Peso Neto:');
  });

  it('prints the footer note at the end', async () => {
    const pdf = await renderer.render(
      makeData({
        texts: {
          ...DEFAULT_TICKET_SETTINGS.texts,
          footerNote: 'Gracias por su visita',
        },
      }),
    );

    expect(pdfText(pdf)).toContain('Gracias por su visita');
  });

  it('never prints the generator without the waste module', async () => {
    const pdf = await renderer.render(
      makeData({
        wasteEnabled: false,
        generator: 'GENERADOR OCULTO',
      }),
    );
    const text = pdfText(pdf);

    expect(text).not.toContain('Generador:');
    expect(text).not.toContain('GENERADOR OCULTO');
  });

  it('renders without an image when the organization has no logo', async () => {
    const pdf = await renderer.render(makeData({ logo: null }));

    expect(pdf.toString('latin1')).not.toContain('/Subtype /Image');
  });

  it('embeds a PNG logo when the organization has one', async () => {
    const pdf = await renderer.render(makeData({ logo: PNG_DATA_URL }));

    expect(pdf.toString('latin1')).toContain('/Subtype /Image');
  });
});
