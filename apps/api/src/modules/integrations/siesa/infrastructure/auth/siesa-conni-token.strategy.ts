import { Injectable } from '@nestjs/common';
import type { SiesaAuthStrategyPort } from '../../domain/ports/siesa-auth-strategy.port';
import type { SiesaConnectionTarget } from '../../domain/ports/siesa-http-client.port';

@Injectable()
export class SiesaConniTokenStrategy implements SiesaAuthStrategyPort {
  getAuthHeaders(
    connection: SiesaConnectionTarget,
  ): Promise<Record<string, string>> {
    return Promise.resolve({
      ConniKey: connection.conniKey,
      ConniToken: connection.conniToken,
    });
  }
}
