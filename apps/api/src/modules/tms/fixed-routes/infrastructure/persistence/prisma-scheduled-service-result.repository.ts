import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type {
  TripStopResult as PrismaScheduledServiceResult,
  StopCollection as PrismaScheduledServiceDischarge,
  StopEvidence as PrismaScheduledServiceResultPhoto,
} from '@prisma/client';
import { PrismaService } from '../../../../platform/prisma/prisma.service';
import { nextSequence } from '../../../../../common/sequence/next-sequence';
import { ScheduledServiceResult } from '../../domain/entities/scheduled-service-result.entity';
import {
  RecordScheduledServiceResultInput,
  ScheduledServiceResultRepositoryPort,
} from '../../domain/ports/scheduled-service-result.repository.port';

type PrismaResultWithDischarges = PrismaScheduledServiceResult & {
  discharges: PrismaScheduledServiceDischarge[];
  photos: PrismaScheduledServiceResultPhoto[];
};

const RESULT_INCLUDE = {
  discharges: true,
  photos: { orderBy: { position: 'asc' } },
} satisfies Prisma.TripStopResultInclude;

function toResultPhoto(photo: PrismaScheduledServiceResultPhoto) {
  return {
    id: photo.id,
    storagePath: photo.storagePath,
    mimeType: photo.mimeType,
    position: photo.position,
  };
}

function toResult(row: PrismaResultWithDischarges): ScheduledServiceResult {
  const signatureRow = row.photos.find((photo) => photo.kind === 'SIGNATURE');
  return {
    ...row,
    photos: row.photos
      .filter((photo) => photo.kind === 'PHOTO')
      .map(toResultPhoto),
    signature: signatureRow ? toResultPhoto(signatureRow) : null,
    executionResult:
      row.executionResult as ScheduledServiceResult['executionResult'],
    discharges: row.discharges.map((discharge) => ({
      id: discharge.id,
      consecutive: discharge.consecutive,
      wasteTypeId: discharge.wasteTypeId,
      quantity: discharge.quantity.toNumber(),
      measurementUnitId: discharge.measurementUnitId,
    })),
  };
}

export async function upsertResultInTx(
  tx: Prisma.TransactionClient,
  input: RecordScheduledServiceResultInput,
): Promise<ScheduledServiceResult> {
  const recordedByMemberId = input.recordedByUserId
    ? ((
        await tx.member.findUnique({
          where: {
            organizationId_userId: {
              organizationId: input.organizationId,
              userId: input.recordedByUserId,
            },
          },
        })
      )?.id ?? null)
    : null;

  const evidence = {
    ...(input.manifestNumber === undefined
      ? {}
      : { manifestNumber: input.manifestNumber }),
    ...(input.receivedByName === undefined
      ? {}
      : { receivedByName: input.receivedByName }),
    ...(input.receivedByDocument === undefined
      ? {}
      : { receivedByDocument: input.receivedByDocument }),
  };

  const result = await tx.tripStopResult.upsert({
    where: { scheduledServiceId: input.scheduledServiceId },
    create: {
      organizationId: input.organizationId,
      scheduledServiceId: input.scheduledServiceId,
      executionResult: input.executionResult,
      servicesAttendedCount: input.servicesAttendedCount,
      recordedAt: new Date(),
      recordedByMemberId,
      ...evidence,
    },
    update: {
      executionResult: input.executionResult,
      servicesAttendedCount: input.servicesAttendedCount,
      recordedAt: new Date(),
      recordedByMemberId,
      ...evidence,
    },
  });

  const previousDischarges = await tx.stopCollection.findMany({
    where: { scheduledServiceResultId: result.id },
    select: { wasteTypeId: true, measurementUnitId: true, consecutive: true },
  });
  const previousUnits = new Map(
    previousDischarges
      .filter((discharge) => discharge.measurementUnitId !== null)
      .map((discharge) => [discharge.wasteTypeId, discharge.measurementUnitId]),
  );
  const previousConsecutives = new Map(
    previousDischarges.map((discharge) => [
      discharge.wasteTypeId,
      discharge.consecutive,
    ]),
  );
  await tx.stopCollection.deleteMany({
    where: { scheduledServiceResultId: result.id },
  });
  if (input.discharges.length > 0) {
    const newCount = input.discharges.filter(
      (discharge) => !previousConsecutives.has(discharge.wasteTypeId),
    ).length;
    let nextConsecutive = 0;
    if (newCount > 0) {
      const lastReserved = await nextSequence(
        tx,
        input.organizationId,
        'DISCHARGE',
        newCount,
      );
      nextConsecutive = lastReserved - newCount + 1;
    }
    await tx.stopCollection.createMany({
      data: input.discharges.map((discharge) => ({
        scheduledServiceResultId: result.id,
        organizationId: input.organizationId,
        consecutive:
          previousConsecutives.get(discharge.wasteTypeId) ?? nextConsecutive++,
        wasteTypeId: discharge.wasteTypeId,
        quantity: discharge.quantity,
        measurementUnitId:
          discharge.measurementUnitId ??
          previousUnits.get(discharge.wasteTypeId) ??
          null,
      })),
    });
  }

  if (input.photos !== undefined) {
    await tx.stopEvidence.deleteMany({
      where: { scheduledServiceResultId: result.id, kind: 'PHOTO' },
    });
    if (input.photos.length > 0) {
      await tx.stopEvidence.createMany({
        data: input.photos.map((photo, position) => ({
          scheduledServiceResultId: result.id,
          kind: 'PHOTO',
          storagePath: photo.storagePath,
          mimeType: photo.mimeType,
          position,
        })),
      });
    }
  }

  if (input.signature !== undefined) {
    await tx.stopEvidence.deleteMany({
      where: { scheduledServiceResultId: result.id, kind: 'SIGNATURE' },
    });
    if (input.signature) {
      await tx.stopEvidence.create({
        data: {
          scheduledServiceResultId: result.id,
          kind: 'SIGNATURE',
          storagePath: input.signature.storagePath,
          mimeType: input.signature.mimeType,
          position: 0,
        },
      });
    }
  }

  const withRelations = await tx.tripStopResult.findUniqueOrThrow({
    where: { id: result.id },
    include: RESULT_INCLUDE,
  });
  return toResult(withRelations);
}

@Injectable()
export class PrismaScheduledServiceResultRepository implements ScheduledServiceResultRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async findByScheduledServiceId(
    scheduledServiceId: string,
  ): Promise<ScheduledServiceResult | null> {
    const row = await this.prisma.tripStopResult.findUnique({
      where: { scheduledServiceId },
      include: RESULT_INCLUDE,
    });
    return row ? toResult(row) : null;
  }

  async upsert(
    input: RecordScheduledServiceResultInput,
  ): Promise<ScheduledServiceResult> {
    return this.prisma.$transaction((tx) => upsertResultInTx(tx, input));
  }
}
