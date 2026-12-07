import { BadRequestException, Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../../../platform/prisma/prisma.service';
import { isModuleEnabled } from '../../../../lib/organization-modules';

const PROVIDER = 'SIESA' as const;

/**
 * ¿La organización tiene Siesa activo? Acepta un cliente de transacción para poder
 * usarse al crear registros dentro de una.
 */
export async function isSiesaEnabledFor(
  db: Pick<Prisma.TransactionClient, 'organizationIntegration'>,
  organizationId: string,
): Promise<boolean> {
  const integration = await db.organizationIntegration.findUnique({
    where: { organizationId_provider: { organizationId, provider: PROVIDER } },
    select: { enabled: true },
  });
  return integration?.enabled ?? false;
}

/**
 * Valor inicial de `client.siesaVerified` para un cliente nuevo. Con Siesa activo, el
 * cliente queda pendiente hasta que la sincronización lo encuentre. Sin Siesa no hay ERP
 * que lo cree, así que nace verificado y no se le aplican las reglas de "cliente nuevo".
 */
export async function initialSiesaVerified(
  db: Pick<Prisma.TransactionClient, 'organizationIntegration'>,
  organizationId: string,
): Promise<boolean> {
  return !(await isSiesaEnabledFor(db, organizationId));
}
const STALE_AFTER_MS = 24 * 60 * 60 * 1000;
const MAX_ERROR_LENGTH = 500;

export const SIESA_NOT_ENABLED_MESSAGE =
  'La integración con Siesa no está activa para esta organización.';

export type SiesaSyncHealth = {
  isHealthy: boolean;
  lastSyncSuccessAt: Date | null;
  lastSyncError: string | null;
};

/**
 * Siesa es una integración opcional por organización (tabla organization_integrations).
 * Una organización sin fila, o con `enabled = false`, trabaja sin Siesa: no se sincronizan
 * clientes, no se consulta cartera y sus clientes no esperan a ser creados en Siesa.
 * Las credenciales de conexión siguen en variables de entorno.
 */
@Injectable()
export class SiesaSyncHealthService {
  constructor(private readonly prisma: PrismaService) {}

  async isEnabled(organizationId: string): Promise<boolean> {
    return isSiesaEnabledFor(this.prisma, organizationId);
  }

  async isCreditCheckActive(organizationId: string): Promise<boolean> {
    return (
      (await isModuleEnabled(this.prisma, organizationId, 'CREDIT_CHECK')) &&
      (await this.isEnabled(organizationId))
    );
  }

  async assertEnabled(organizationId: string): Promise<void> {
    if (!(await this.isEnabled(organizationId))) {
      throw new BadRequestException(SIESA_NOT_ENABLED_MESSAGE);
    }
  }

  /** Organizaciones con Siesa activo (para la sincronización diaria). */
  async enabledOrganizationIds(): Promise<string[]> {
    const rows = await this.prisma.organizationIntegration.findMany({
      where: { provider: PROVIDER, enabled: true },
      select: { organizationId: true },
    });
    return rows.map((row) => row.organizationId);
  }

  // Solo se actualiza una integración que ya existe: registrar una sincronización
  // nunca debe activar Siesa en una organización que no lo tiene.
  async recordSuccess(organizationId: string): Promise<void> {
    await this.prisma.organizationIntegration.updateMany({
      where: { organizationId, provider: PROVIDER },
      data: {
        lastSyncSuccessAt: new Date(),
        lastSyncErrorAt: null,
        lastSyncError: null,
      },
    });
  }

  async recordFailure(organizationId: string, message: string): Promise<void> {
    await this.prisma.organizationIntegration.updateMany({
      where: { organizationId, provider: PROVIDER },
      data: {
        lastSyncErrorAt: new Date(),
        lastSyncError: message.slice(0, MAX_ERROR_LENGTH),
      },
    });
  }

  async getHealth(organizationId: string): Promise<SiesaSyncHealth> {
    const integration = await this.prisma.organizationIntegration.findUnique({
      where: {
        organizationId_provider: { organizationId, provider: PROVIDER },
      },
      select: { lastSyncSuccessAt: true, lastSyncError: true },
    });
    const lastSyncSuccessAt = integration?.lastSyncSuccessAt ?? null;
    const lastSyncError = integration?.lastSyncError ?? null;
    const isStale =
      !lastSyncSuccessAt ||
      Date.now() - lastSyncSuccessAt.getTime() > STALE_AFTER_MS;
    return {
      isHealthy: !isStale && !lastSyncError,
      lastSyncSuccessAt,
      lastSyncError,
    };
  }
}
