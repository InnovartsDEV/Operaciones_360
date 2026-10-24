import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../../../prisma/prisma.service';
import { SiesaClientsSyncService } from './siesa-clients-sync.service';

@Injectable()
export class SiesaClientsSyncScheduler {
  private readonly logger = new Logger('App - SiesaClientsSyncScheduler');

  constructor(
    private readonly clientsSync: SiesaClientsSyncService,
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
  ) {}

  @Cron(CronExpression.EVERY_DAY_AT_6AM, { timeZone: 'America/Bogota' })
  async syncDaily(): Promise<void> {
    const slug = this.config.get<string>('CLIENT_PORTAL_ORG_SLUG');
    const organization = slug
      ? await this.prisma.organization.findUnique({ where: { slug } })
      : null;
    if (!organization) {
      this.logger.warn(
        'Sincronización diaria de clientes Siesa omitida: no se encontró la organización de CLIENT_PORTAL_ORG_SLUG.',
      );
      return;
    }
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
