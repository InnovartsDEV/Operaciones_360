import { Injectable } from '@nestjs/common';
import type { SiesaAuthStrategyPort } from '../../domain/ports/siesa-auth-strategy.port';
import { SiesaConfigService } from '../http/siesa-config.service';

@Injectable()
export class SiesaConniTokenStrategy implements SiesaAuthStrategyPort {
  constructor(private readonly siesaConfig: SiesaConfigService) {}

  getAuthHeaders(): Promise<Record<string, string>> {
    return Promise.resolve({
      ConniKey: this.siesaConfig.conniKey,
      ConniToken: this.siesaConfig.conniToken,
    });
  }
}
