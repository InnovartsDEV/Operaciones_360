import { ConfigService } from '@nestjs/config';
import { createTransport } from 'nodemailer';
import type { AssignmentNoticeDetails } from '../../domain/ports/mail.port';
import { NodemailerMailAdapter } from './nodemailer-mail.adapter';
import { parseBrandLogo, runWithMailBrand } from '../templates/mail-brand';

jest.mock('nodemailer', () => ({
  createTransport: jest.fn(),
}));

const sendMail = jest.fn();

function build() {
  sendMail.mockReset().mockResolvedValue({});
  jest.mocked(createTransport).mockReturnValue({
    sendMail,
    verify: jest.fn().mockResolvedValue(true),
  } as unknown as ReturnType<typeof createTransport>);
  return new NodemailerMailAdapter(new ConfigService({}));
}

const details = (
  overrides: Partial<AssignmentNoticeDetails> = {},
): AssignmentNoticeDetails => ({
  kind: 'SERVICIO',
  change: 'ASIGNACION',
  recipientName: 'Ana',
  recipientRole: null,
  reference: 'SVC-1',
  vehiclePlate: 'ABC123',
  previousVehiclePlate: null,
  driverName: 'Juan',
  serviceDate: '2026-08-27',
  pickupTime: '09:00',
  clientName: 'Cliente SA',
  weekdays: null,
  crew: [],
  reason: null,
  ...overrides,
});

type SentMail = { html: string; text: string };

async function render(
  adapter: NodemailerMailAdapter,
  d: AssignmentNoticeDetails,
) {
  await adapter.sendAssignmentNotice('ana@x.co', d);
  return (sendMail.mock.calls as unknown[][])[0][0] as SentMail;
}

describe('NodemailerMailAdapter.sendAssignmentNotice waste types', () => {
  it.each(['ASIGNACION', 'MODIFICACION'] as const)(
    'includes the Residuo(s) line on %s when the service has types',
    async (change) => {
      const adapter = build();

      const mail = await render(
        adapter,
        details({ change, wasteTypeNames: ['Aceites', 'Lodos'] }),
      );

      expect(mail.html).toContain(
        '<strong>Residuo(s):</strong> Aceites, Lodos',
      );
      expect(mail.text).toContain('Residuo(s): Aceites, Lodos');
    },
  );

  it.each([[[]], [undefined]])(
    'omits the Residuo(s) line when there are no types (%j)',
    async (wasteTypeNames) => {
      const adapter = build();

      const mail = await render(adapter, details({ wasteTypeNames }));

      expect(mail.html).not.toContain('Residuo(s)');
      expect(mail.text).not.toContain('Residuo(s)');
    },
  );

  it.each(['REASIGNACION', 'DESASIGNACION'] as const)(
    'does not show the Residuo(s) line on %s',
    async (change) => {
      const adapter = build();

      const mail = await render(
        adapter,
        details({ change, wasteTypeNames: ['Aceites'] }),
      );

      expect(mail.html).not.toContain('Residuo(s)');
      expect(mail.text).not.toContain('Residuo(s)');
    },
  );

  it('does not show the Residuo(s) line for other notice kinds', async () => {
    const adapter = build();

    const mail = await render(
      adapter,
      details({ kind: 'RUTA_FIJA', wasteTypeNames: ['Aceites'] }),
    );

    expect(mail.html).not.toContain('Residuo(s)');
  });

  it('escapes waste type names in the HTML body', async () => {
    const adapter = build();

    const mail = await render(
      adapter,
      details({ wasteTypeNames: ['<b>Lodos</b>'] }),
    );

    expect(mail.html).not.toContain('<b>Lodos</b>');
    expect(mail.html).toContain('&lt;b&gt;Lodos&lt;/b&gt;');
  });
});

describe('NodemailerMailAdapter.sendCollectionRecordedEmail', () => {
  const details = (wasteEnabled: boolean) => ({
    clientName: 'Cliente de prueba',
    serviceNumber: 'SV-1',
    folio: 'SOL-00001',
    recordedAt: '2026-12-17T15:00:00.000Z',
    manifestNumber: 'MAN-1',
    wasteEnabled,
    discharges: [
      {
        wasteTypeName: 'Aceite',
        disposalCellName: 'Celda 1',
        quantity: 2,
        unitName: 'kg',
      },
    ],
    portalUrl: 'https://app.example.com/portal/1',
  });

  it('hides the disposal cell and uses Producto without WASTE', async () => {
    const adapter = build();

    await adapter.sendCollectionRecordedEmail('ana@x.co', details(false));

    const mail = (sendMail.mock.calls as unknown[][])[0][0] as SentMail & {
      subject?: string;
    };
    expect(mail.subject).toBe('Servicio realizado – Servicio SV-1');
    expect(mail.html).toContain('Producto');
    expect(mail.html).not.toContain('Tipo de residuo');
    expect(mail.html).not.toContain('Celda de disposición');
    expect(mail.text).not.toContain('Celda de disposición');
    expect(mail.text).toContain('Aceite · 2 kg');
  });

  it('uses the configured document label and omits it when hidden', async () => {
    const adapter = build();

    await adapter.sendCollectionRecordedEmail('ana@x.co', {
      ...details(true),
      documentLabel: 'Número de remesa',
    });

    const mail = (sendMail.mock.calls as unknown[][])[0][0] as SentMail;
    expect(mail.html).toContain('Número de remesa: MAN-1');
    expect(mail.text).toContain('Número de remesa: MAN-1');

    sendMail.mockClear();
    await adapter.sendCollectionRecordedEmail('ana@x.co', {
      ...details(true),
      documentLabel: null,
    });

    const hidden = (sendMail.mock.calls as unknown[][])[0][0] as SentMail;
    expect(hidden.html).not.toContain('Número de manifiesto');
    expect(hidden.text).not.toContain('Número de manifiesto');
  });

  it('keeps Residuo and the disposal cell with WASTE', async () => {
    const adapter = build();

    await adapter.sendCollectionRecordedEmail('ana@x.co', details(true));

    const mail = (sendMail.mock.calls as unknown[][])[0][0] as SentMail & {
      subject?: string;
    };
    expect(mail.subject).toBe('Recolección realizada – Servicio SV-1');
    expect(mail.html).toContain('Tipo de residuo');
    expect(mail.html).toContain('Celda de disposición');
    expect(mail.text).toContain(
      'Aceite · Celda de disposición: Celda 1 · 2 kg',
    );
  });
});

describe('NodemailerMailAdapter.sendWorkflowNotice', () => {
  it('usa el HTML personalizado sanitizado cuando viene la plantilla', async () => {
    const adapter = build();

    await adapter.sendWorkflowNotice(['ana@x.co'], {
      subject: 'Hola',
      body: 'Texto de respaldo',
      html: '<p style="color:#055114" onclick="alert(1)">Hola</p><script>alert(1)</script>',
    });

    const mail = (sendMail.mock.calls as unknown[][])[0][0] as SentMail;
    expect(mail.html).toContain('<p style="color:#055114">Hola</p>');
    expect(mail.html).not.toContain('script');
    expect(mail.html).not.toContain('onclick');
    expect(mail.text).toContain('Texto de respaldo');
  });

  it('mantiene el diseño predeterminado si no hay HTML', async () => {
    const adapter = build();

    await adapter.sendWorkflowNotice(['ana@x.co'], {
      subject: 'Hola',
      body: 'Texto de respaldo',
    });

    const mail = (sendMail.mock.calls as unknown[][])[0][0] as SentMail;
    expect(mail.html).toContain('<!doctype html>');
    expect(mail.html).toContain('Texto de respaldo');
  });
});

describe('NodemailerMailAdapter brand', () => {
  type BrandedMail = SentMail & {
    from: string;
    attachments: { cid: string; contentType?: string; filename: string }[];
  };
  const PNG_DATA_URL =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const sent = () => (sendMail.mock.calls as unknown[][])[0][0] as BrandedMail;

  it('uses the Operations360 brand without an organization', async () => {
    const adapter = build();

    await adapter.sendAssignmentNotice('ana@x.co', details());

    const mail = sent();
    expect(mail.from).toBe('"Operations360" <no-reply@operations360.local>');
    expect(mail.html).toContain('alt="Operations360"');
    expect(mail.text).toContain('© 2026 Operations360');
    expect(mail.attachments).toEqual([
      expect.objectContaining({ cid: 'logo', filename: 'logo.png' }),
    ]);
  });

  it('uses the organization name and inline logo', async () => {
    const adapter = build();

    await runWithMailBrand(
      { name: 'Gan Dynamic S.A.S.', logo: parseBrandLogo(PNG_DATA_URL) },
      () => adapter.sendAssignmentNotice('ana@x.co', details()),
    );

    const mail = sent();
    expect(mail.from).toBe(
      '"Gan Dynamic S.A.S." <no-reply@operations360.local>',
    );
    expect(mail.html).toContain('alt="Gan Dynamic S.A.S."');
    expect(mail.html).toContain('src="cid:logo"');
    expect(mail.html).not.toContain('Operations360');
    expect(mail.text).toContain('© 2026 Gan Dynamic S.A.S.');
    expect(mail.attachments).toEqual([
      expect.objectContaining({
        cid: 'logo',
        filename: 'logo.png',
        contentType: 'image/png',
      }),
    ]);
  });

  it('shows the organization name instead of a logo when it has none', async () => {
    const adapter = build();

    await runWithMailBrand({ name: 'Terew', logo: null }, () =>
      adapter.sendAssignmentNotice('ana@x.co', details()),
    );

    const mail = sent();
    expect(mail.html).not.toContain('<img');
    expect(mail.html).toContain('>Terew</span>');
    expect(mail.attachments).toEqual([]);
  });
});
