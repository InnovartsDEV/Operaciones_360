import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../../../platform/prisma/prisma.service';
import { SiesaClientsSyncService } from './siesa-clients-sync.service';
import { SiesaSyncHealthService } from './siesa-sync-health.service';

/**
 * Sincronización diaria de clientes desde Siesa, para cada organización que tiene
 * la integración activa (organization_integrations, provider SIESA).
 */
@Injectable()
export class SiesaClientsSyncScheduler {
  private readonly logger = new Logger('App - SiesaClientsSyncScheduler');

  constructor(
    private readonly clientsSync: SiesaClientsSyncService,
    private readonly siesaIntegration: SiesaSyncHealthService,
    private readonly prisma: PrismaService,
  ) {}

  @Cron(CronExpression.EVERY_DAY_AT_6AM, { timeZone: 'America/Bogota' })
  async syncDaily(): Promise<void> {
    const organizationIds =
      await this.siesaIntegration.enabledOrganizationIds();
    if (organizationIds.length === 0) {
      this.logger.log(
        'Sincronización diaria de clientes Siesa omitida: ninguna organización tiene Siesa activo.',
      );
      return;
    }
    const organizations = await this.prisma.organization.findMany({
      where: { id: { in: organizationIds } },
      select: { id: true, name: true },
    });
    for (const organization of organizations) {
      try {
        const clients = await this.clientsSync.pullClients(organization.id);
        this.logger.log(
          `Sincronización diaria de clientes Siesa completada para ${organization.name}: ${clients.length} clientes.`,
        );
      } catch (error) {
        this.logger.error(
          `Falló la sincronización diaria de clientes Siesa para ${organization.name}: ${
            error instanceof Error ? error.message : 'error desconocido'
          }`,
        );
      }
    }
  }
}
