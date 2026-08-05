import { Inject, Injectable } from '@nestjs/common';
import {
  CLIENT_REPOSITORY,
  type ClientRepositoryPort,
} from '../../../clients/domain/ports/client.repository.port';
import type {
  CarteraCheckPort,
  CarteraCheckResult,
} from '../../domain/ports/cartera-check.port';

const UP_TO_DATE_STATUS = 'AL_DIA';

@Injectable()
export class LocalCarteraCheckAdapter implements CarteraCheckPort {
  constructor(
    @Inject(CLIENT_REPOSITORY)
    private readonly clientRepository: ClientRepositoryPort,
  ) {}

  async check(
    organizationId: string,
    documentNumber: string,
  ): Promise<CarteraCheckResult> {
    const client = await this.clientRepository.findByDocument(
      organizationId,
      documentNumber,
    );
    if (!client) {
      return { found: false, hasOverdue: false, clientId: null };
    }
    const hasOverdue =
      client.daysDelinquent > 0 || client.creditStatus !== UP_TO_DATE_STATUS;
    return { found: true, hasOverdue, clientId: client.id };
  }
}
