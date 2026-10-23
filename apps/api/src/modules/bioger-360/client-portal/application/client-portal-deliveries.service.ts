import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
} from '@nestjs/common';
import {
  CLIENT_DELIVERY_NO_CONTRACT_MESSAGE,
  WASTE_REQUEST_CATALOG_CODES,
  type ClientDeliveryReference,
  type ClientRecurringDelivery,
  type ClientRecurringDeliveryAction,
  type CreateClientDelivery,
  type CreateClientRecurringDelivery,
} from '@repo/shared';
import { bogotaTodayDate } from '../../../../common/date/bogota-date';
import {
  MAIL_PORT,
  type ClientDeliveryScheduledAlertDetails,
  type MailPort,
} from '../../../mail/domain/ports/mail.port';
import { PrismaService } from '../../../prisma/prisma.service';
import { ClientRecurringDeliveriesService } from '../../../route-scheduling/fixed-routes/application/client-recurring-deliveries.service';
import { ClientDeliveriesService } from '../../../route-scheduling/scheduled-services/application/client-deliveries.service';

const ELIGIBLE_STATUSES = ['PROGRAMADA', 'CERRADA'] as const;

type EligibleRequest = {
  id: string;
  folio: string;
  contractStartDate: string;
  contractEndDate: string;
  wasteTypeIds: Set<string>;
};

type DeliveryWasteInput = {
  wasteTypeId: string;
  quantity: number;
  measurementUnitId: string;
};

function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

@Injectable()
export class ClientPortalDeliveriesService {
  private readonly logger = new Logger('App - ClientPortalDeliveries');

  constructor(
    private readonly prisma: PrismaService,
    private readonly deliveries: ClientDeliveriesService,
    private readonly recurring: ClientRecurringDeliveriesService,
    @Inject(MAIL_PORT) private readonly mailer: MailPort,
  ) {}

  async listReferences(
    userId: string,
    organizationId: string,
  ): Promise<ClientDeliveryReference[]> {
    const clientId = await this.requireClientId(userId, organizationId);
    const today = bogotaTodayDate();
    const requests = await this.prisma.wasteRequest.findMany({
      where: {
        organizationId,
        clientId,
        deletedAt: null,
        requiresTransport: false,
        status: { in: [...ELIGIBLE_STATUSES] },
        contractStartDate: { not: null },
        contractEndDate: { not: null, gte: today },
      },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        folio: true,
        contractStartDate: true,
        contractEndDate: true,
        items: {
          select: {
            wasteTypeId: true,
            measurementUnitId: true,
            wasteType: { select: { name: true } },
          },
        },
      },
    });
    const unitIds = [
      ...new Set(
        requests.flatMap((request) =>
          request.items.map((item) => item.measurementUnitId),
        ),
      ),
    ];
    const units =
      unitIds.length > 0
        ? await this.prisma.parameter.findMany({
            where: { id: { in: unitIds } },
            select: { id: true, name: true },
          })
        : [];
    const unitNames = new Map(units.map((unit) => [unit.id, unit.name]));
    return requests.map((request) => {
      const seen = new Set<string>();
      return {
        wasteRequestId: request.id,
        folio: request.folio,
        contractStartDate: request.contractStartDate
          ? isoDate(request.contractStartDate)
          : null,
        contractEndDate: request.contractEndDate
          ? isoDate(request.contractEndDate)
          : null,
        wastes: request.items.flatMap((item) => {
          if (seen.has(item.wasteTypeId)) return [];
          seen.add(item.wasteTypeId);
          return [
            {
              wasteTypeId: item.wasteTypeId,
              wasteTypeName: item.wasteType.name,
              measurementUnitId: item.measurementUnitId,
              measurementUnitName:
                unitNames.get(item.measurementUnitId) ?? null,
            },
          ];
        }),
      };
    });
  }

  async scheduleAdditional(
    userId: string,
    organizationId: string,
    dto: CreateClientDelivery,
  ) {
    const clientId = await this.requireClientId(userId, organizationId);
    this.assertNotPast(dto.date);
    const reference = await this.requireEligible(
      organizationId,
      clientId,
      dto.referenceWasteRequestId,
      dto.date,
      dto.date,
    );
    await this.assertWastes(organizationId, reference, dto.wastes);
    const scheduled = await this.deliveries.scheduleAdditional({
      organizationId,
      clientId,
      referenceWasteRequestId: reference.id,
      vehicleId: dto.vehicleId,
      driverId: dto.driverId,
      serviceDate: dto.date,
      pickupTime: dto.time,
      label: `Entrega adicional ${reference.folio}`,
      wastes: dto.wastes,
    });
    await this.notifyCommercial(organizationId, clientId, {
      referenceFolio: reference.folio,
      kind: 'ADICIONAL',
      schedule: dto.date,
      pickupTime: dto.time,
      vehiclePlate: scheduled.vehiclePlate,
      driverName: scheduled.driverName,
      wastes: dto.wastes,
    });
    return scheduled;
  }

  async listRecurring(
    userId: string,
    organizationId: string,
  ): Promise<ClientRecurringDelivery[]> {
    const clientId = await this.requireClientId(userId, organizationId);
    const rows = await this.recurring.list(organizationId, clientId);
    return this.attachFolios(rows);
  }

  async createRecurring(
    userId: string,
    organizationId: string,
    dto: CreateClientRecurringDelivery,
  ) {
    const clientId = await this.requireClientId(userId, organizationId);
    this.assertNotPast(dto.startDate);
    const reference = await this.requireEligible(
      organizationId,
      clientId,
      dto.referenceWasteRequestId,
      dto.startDate,
      dto.endDate,
    );
    await this.assertWastes(organizationId, reference, dto.wastes);
    const client = await this.prisma.client.findUnique({
      where: { id: clientId },
      select: { address: true },
    });
    const created = await this.recurring.create({
      organizationId,
      clientId,
      referenceWasteRequestId: reference.id,
      name: `Entregas ${reference.folio}`,
      weekdays: dto.weekdays,
      time: dto.time,
      startDate: dto.startDate,
      endDate: dto.endDate,
      vehicleId: dto.vehicleId,
      driverId: dto.driverId,
      address: client?.address ?? null,
      wastes: dto.wastes,
    });
    await this.notifyCommercial(organizationId, clientId, {
      referenceFolio: reference.folio,
      kind: 'RECURRENTE',
      schedule: `${dto.weekdays.join(', ')} · del ${dto.startDate} al ${dto.endDate}`,
      pickupTime: dto.time,
      vehiclePlate: created.vehiclePlate,
      driverName: created.driverName,
      wastes: dto.wastes,
    });
    return { id: created.id };
  }

  async applyRecurringAction(
    userId: string,
    organizationId: string,
    routeId: string,
    dto: ClientRecurringDeliveryAction,
  ): Promise<ClientRecurringDelivery> {
    const clientId = await this.requireClientId(userId, organizationId);
    const row = await this.recurring.applyAction(
      organizationId,
      clientId,
      routeId,
      dto.action,
    );
    const [withFolio] = await this.attachFolios([row]);
    return withFolio;
  }

  private async attachFolios(
    rows: ClientRecurringDelivery[],
  ): Promise<ClientRecurringDelivery[]> {
    const ids = [
      ...new Set(
        rows
          .map((row) => row.referenceWasteRequestId)
          .filter((id): id is string => !!id),
      ),
    ];
    if (ids.length === 0) return rows;
    const requests = await this.prisma.wasteRequest.findMany({
      where: { id: { in: ids } },
      select: { id: true, folio: true },
    });
    const folios = new Map(
      requests.map((request) => [request.id, request.folio]),
    );
    return rows.map((row) => ({
      ...row,
      referenceFolio: row.referenceWasteRequestId
        ? (folios.get(row.referenceWasteRequestId) ?? null)
        : null,
    }));
  }

  private assertNotPast(date: string) {
    if (date < isoDate(bogotaTodayDate())) {
      throw new BadRequestException('La fecha no puede ser anterior a hoy.');
    }
  }

  private async requireEligible(
    organizationId: string,
    clientId: string,
    wasteRequestId: string,
    fromDate: string,
    toDate: string,
  ): Promise<EligibleRequest> {
    const request = await this.prisma.wasteRequest.findFirst({
      where: {
        id: wasteRequestId,
        organizationId,
        clientId,
        deletedAt: null,
        requiresTransport: false,
        status: { in: [...ELIGIBLE_STATUSES] },
      },
      select: {
        id: true,
        folio: true,
        contractStartDate: true,
        contractEndDate: true,
        items: { select: { wasteTypeId: true } },
      },
    });
    if (!request || !request.contractStartDate || !request.contractEndDate) {
      throw new ConflictException(CLIENT_DELIVERY_NO_CONTRACT_MESSAGE);
    }
    const contractStartDate = isoDate(request.contractStartDate);
    const contractEndDate = isoDate(request.contractEndDate);
    if (fromDate < contractStartDate || toDate > contractEndDate) {
      throw new ConflictException(CLIENT_DELIVERY_NO_CONTRACT_MESSAGE);
    }
    return {
      id: request.id,
      folio: request.folio,
      contractStartDate,
      contractEndDate,
      wasteTypeIds: new Set(request.items.map((item) => item.wasteTypeId)),
    };
  }

  private async assertWastes(
    organizationId: string,
    reference: EligibleRequest,
    wastes: DeliveryWasteInput[],
  ) {
    if (
      wastes.some((waste) => !reference.wasteTypeIds.has(waste.wasteTypeId))
    ) {
      throw new BadRequestException(
        'Solo puedes entregar los residuos de la solicitud de referencia.',
      );
    }
    const unitIds = [
      ...new Set(wastes.map((waste) => waste.measurementUnitId)),
    ];
    const valid = await this.prisma.parameter.count({
      where: {
        id: { in: unitIds },
        organizationId,
        active: true,
        deletedAt: null,
        parameterType: {
          code: WASTE_REQUEST_CATALOG_CODES.measurementUnit,
          deletedAt: null,
        },
      },
    });
    if (valid !== unitIds.length) {
      throw new BadRequestException(
        'Una o más unidades de medida no son válidas.',
      );
    }
  }

  private async notifyCommercial(
    organizationId: string,
    clientId: string,
    input: {
      referenceFolio: string;
      kind: ClientDeliveryScheduledAlertDetails['kind'];
      schedule: string;
      pickupTime: string;
      vehiclePlate: string;
      driverName: string;
      wastes: DeliveryWasteInput[];
    },
  ): Promise<void> {
    try {
      const [settings, organization, client] = await Promise.all([
        this.prisma.wasteRequestNotificationSettings.findUnique({
          where: { organizationId },
          select: { commercialEmails: true },
        }),
        this.prisma.organization.findUnique({
          where: { id: organizationId },
          select: { name: true },
        }),
        this.prisma.client.findUnique({
          where: { id: clientId },
          select: { name: true },
        }),
      ]);
      const recipients = settings?.commercialEmails ?? [];
      if (recipients.length === 0) return;
      const [wasteTypes, units] = await Promise.all([
        this.prisma.tipoResiduo.findMany({
          where: { id: { in: input.wastes.map((w) => w.wasteTypeId) } },
          select: { id: true, name: true },
        }),
        this.prisma.parameter.findMany({
          where: { id: { in: input.wastes.map((w) => w.measurementUnitId) } },
          select: { id: true, name: true },
        }),
      ]);
      const wasteNames = new Map(wasteTypes.map((w) => [w.id, w.name]));
      const unitNames = new Map(units.map((u) => [u.id, u.name]));
      await this.mailer.sendClientDeliveryScheduledAlert(recipients, {
        clientName: client?.name ?? 'Cliente',
        referenceFolio: input.referenceFolio,
        kind: input.kind,
        schedule: input.schedule,
        pickupTime: input.pickupTime,
        vehiclePlate: input.vehiclePlate,
        driverName: input.driverName,
        organizationName: organization?.name ?? '',
        wastes: input.wastes.map((waste) => ({
          wasteTypeName: wasteNames.get(waste.wasteTypeId) ?? '',
          quantity: waste.quantity,
          unitName: unitNames.get(waste.measurementUnitId) ?? null,
        })),
      });
    } catch (error) {
      this.logger.warn(
        `No se pudo notificar la entrega del cliente: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }

  private async requireClientId(
    userId: string,
    organizationId: string,
  ): Promise<string> {
    const account = await this.prisma.clientPortalAccount.findFirst({
      where: { userId, organizationId, client: { deletedAt: null } },
      select: { clientId: true },
    });
    if (!account) {
      throw new ForbiddenException(
        'No tienes acceso al portal de esta organización.',
      );
    }
    return account.clientId;
  }
}
