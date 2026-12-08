import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { WeighingTripEvidence } from '@repo/shared';
import { CollectionEvidenceService } from '../../../tms/scheduled-services/application/collection-evidence.service';
import {
  DISPOSAL_TRIP_REPOSITORY,
  type DisposalTripRepositoryPort,
} from '../domain/ports/disposal-trip.repository.port';

@Injectable()
export class TripEvidenceService {
  constructor(
    @Inject(DISPOSAL_TRIP_REPOSITORY)
    private readonly disposalTrips: DisposalTripRepositoryPort,
    private readonly collectionEvidence: CollectionEvidenceService,
  ) {}

  async list(
    organizationId: string,
    tripId: string,
  ): Promise<WeighingTripEvidence[]> {
    const trip = await this.findTrip(organizationId, tripId);
    return this.collectionEvidence.findForServices(
      organizationId,
      trip.entries.map((entry) => entry.scheduledServiceId),
    );
  }

  async getPhoto(
    organizationId: string,
    tripId: string,
    serviceId: string,
    photoId: string,
  ): Promise<{ absolutePath: string; mimeType: string }> {
    const trip = await this.findTrip(organizationId, tripId);
    const belongs = trip.entries.some(
      (entry) => entry.scheduledServiceId === serviceId,
    );
    if (!belongs) {
      throw new NotFoundException('Evidencia no encontrada.');
    }
    return this.collectionEvidence.getPhoto(organizationId, serviceId, photoId);
  }

  private async findTrip(organizationId: string, tripId: string) {
    const trip = await this.disposalTrips.findById(organizationId, tripId);
    if (!trip) throw new NotFoundException('Viaje no encontrado.');
    return trip;
  }
}
