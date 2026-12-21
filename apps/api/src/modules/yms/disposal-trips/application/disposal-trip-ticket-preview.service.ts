import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  businessTerms,
  formatSequenceCode,
  parseBranding,
  resolveTicketHeader,
  type TicketSettings,
} from '@repo/shared';
import type { TicketPreviewPort } from '../../../core/organization-settings/domain/ports/ticket-preview.port';
import { PrismaService } from '../../../platform/prisma/prisma.service';
import { getEnabledModules } from '../../../../lib/organization-modules';
import { getWeighingTicketFormat } from '../../../../lib/ticket-number';
import {
  TICKET_RENDERER_PORT,
  type TicketRendererPort,
} from '../domain/ports/ticket-renderer.port';
import type { TicketData } from '../domain/ticket/ticket-data';
import { buildTicketVerificationUrl } from '../domain/ticket/ticket-format';

@Injectable()
export class DisposalTripTicketPreviewService implements TicketPreviewPort {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    @Inject(TICKET_RENDERER_PORT)
    private readonly renderer: TicketRendererPort,
  ) {}

  async render(
    organizationId: string,
    settings: TicketSettings,
  ): Promise<Buffer> {
    const [organization, modules, ticketFormat] = await Promise.all([
      this.prisma.organization.findUnique({
        where: { id: organizationId },
        select: { name: true, nit: true, metadata: true, logo: true },
      }),
      getEnabledModules(this.prisma, organizationId),
      getWeighingTicketFormat(this.prisma, organizationId),
    ]);
    const header = organization
      ? resolveTicketHeader(settings.header, organization)
      : {
          titleLines: ['Empresa de ejemplo S.A.S.', 'NIT 900.000.000-0'],
          detailLines: ['Planta principal', 'Calle 1 # 2-3, Ciudad'],
        };
    const logo =
      organization?.logo ??
      parseBranding(organization?.metadata).logoUrl ??
      null;
    const wasteEnabled = modules.has('WASTE');
    const sampleItem = `${businessTerms(wasteEnabled).itemTitle} de ejemplo`;
    const data: TicketData = {
      header,
      logo,
      fields: settings.fields,
      texts: settings.texts,
      wasteEnabled,
      stage: 'exit',
      ticketNumber: formatSequenceCode(ticketFormat, 123),
      client: 'Cliente de ejemplo S.A.S.',
      nit: '900.000.000-0',
      generator: 'Generador de ejemplo S.A.S.',
      plate: 'ABC123',
      firstWeightAt: '24/08/2026 03:04:27 p. m.',
      secondWeightAtLabel: 'Fecha Peso 2',
      secondWeightAt: '24/08/2026 03:54:27 p. m.',
      firstWeight: '29.100 kg',
      secondWeightLabel: 'Peso 2',
      secondWeight: '10.970 kg',
      netWeight: '18.130 kg',
      netWeightMethod: 'Entrada - salida',
      allocation: `${sampleItem} · Cliente de ejemplo S.A.S.: 18.130 kg`,
      vehicleType: 'Camión sencillo',
      capacity: '99.999 kg',
      driver: 'Conductor de ejemplo',
      product: sampleItem,
      entryType: 'Ruta fija',
      origin: 'Origen de ejemplo',
      destination: 'Destino de ejemplo',
      note: 'Observación de ejemplo',
      verificationUrl: buildTicketVerificationUrl(
        this.config.get<string>('WEB_URL') ?? 'http://localhost:5173',
        '00000000-0000-7000-8000-000000000000',
      ),
    };
    return this.renderer.render(data);
  }
}
