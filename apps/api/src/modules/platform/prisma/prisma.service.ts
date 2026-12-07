import {
  Injectable,
  InternalServerErrorException,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import { currentOrganizationScope } from '../../../common/organization-scope/organization-scope.context';
import {
  applyOrganizationScope,
  resolveOrganizationScopeMode,
  type OrganizationScopeMode,
} from '../../../common/organization-scope/organization-scope.rules';

const scopeLogger = new Logger('OrganizationScope');
const reported = new Set<string>();

function enforce(
  mode: OrganizationScopeMode,
  model: string | undefined,
  operation: string,
  args: unknown,
): unknown {
  if (mode === 'off') return args;
  const scope = currentOrganizationScope();
  if (!scope || scope.crossOrganization) return args;
  const decision = applyOrganizationScope(
    model,
    operation,
    args,
    scope.organizationId,
  );
  if (decision.kind === 'allow') return decision.args;
  const line = `${decision.reason} | ${scope.route} | empresa activa ${scope.organizationId ?? 'ninguna'}`;
  if (mode === 'strict') {
    scopeLogger.error(line);
    throw new InternalServerErrorException(
      'La consulta no está limitada a la empresa activa.',
    );
  }
  const key = `${decision.reason}|${scope.route}`;
  if (!reported.has(key)) {
    reported.add(key);
    scopeLogger.warn(line);
  }
  return args;
}

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger('App - Database');

  constructor() {
    const pool = new Pool({
      connectionString: process.env.DATABASE_URL as string,
    });
    const adapter = new PrismaPg(pool);
    super({ adapter });
    const mode = resolveOrganizationScopeMode(
      process.env.ORGANIZATION_SCOPE_MODE,
    );
    return this.$extends({
      query: {
        $allModels: {
          $allOperations({ model, operation, args, query }) {
            return query(enforce(mode, model, operation, args) as typeof args);
          },
        },
      },
    }) as unknown as PrismaService;
  }

  async onModuleInit() {
    try {
      await this.$connect();
      this.logger.log('Database connected successfully.');
    } catch (error) {
      this.logger.error('Error connecting to Database:', error);
      throw error;
    }
  }

  async onModuleDestroy() {
    await this.$disconnect();
    this.logger.log('Database disconnected successfully.');
  }
}
