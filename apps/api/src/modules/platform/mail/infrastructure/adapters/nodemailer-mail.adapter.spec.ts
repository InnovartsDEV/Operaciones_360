import { ConfigService } from '@nestjs/config';
import { createTransport } from 'nodemailer';
import type { AssignmentNoticeDetails } from '../../domain/ports/mail.port';
import { NodemailerMailAdapter } from './nodemailer-mail.adapter';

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
