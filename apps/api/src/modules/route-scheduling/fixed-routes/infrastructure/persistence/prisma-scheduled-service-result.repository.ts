import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type {
  ScheduledServiceResult as PrismaScheduledServiceResult,
  ScheduledServiceDischarge as PrismaScheduledServiceDischarge,
  ScheduledServiceResultPhoto as PrismaScheduledServiceResultPhoto,
} from '@prisma/client';
import { PrismaService } from '../../../../prisma/prisma.service';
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
} satisfies Prisma.ScheduledServiceResultInclude;

function toResult(row: PrismaResultWithDischarges): ScheduledServiceResult {
  return {
    ...row,
    photos: row.photos.map((photo) => ({
      id: photo.id,
      storagePath: photo.storagePath,
      mimeType: photo.mimeType,
      position: photo.position,
    })),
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
  };

  const result = await tx.scheduledServiceResult.upsert({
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

  const previousDischarges = await tx.scheduledServiceDischarge.findMany({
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
  await tx.scheduledServiceDischarge.deleteMany({
    where: { scheduledServiceResultId: result.id },
  });
  if (input.discharges.length > 0) {
    const newCount = input.discharges.filter(
      (discharge) => !previousConsecutives.has(discharge.wasteTypeId),
    ).length;
    let nextConsecutive = 0;
    if (newCount > 0) {
      const counter = await tx.scheduledServiceDischargeCounter.upsert({
        where: { organizationId: input.organizationId },
        create: { organizationId: input.organizationId, lastNumber: newCount },
        update: { lastNumber: { increment: newCount } },
        select: { lastNumber: true },
      });
      nextConsecutive = counter.lastNumber - newCount + 1;
    }
    await tx.scheduledServiceDischarge.createMany({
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
    await tx.scheduledServiceResultPhoto.deleteMany({
      where: { scheduledServiceResultId: result.id },
    });
    if (input.photos.length > 0) {
      await tx.scheduledServiceResultPhoto.createMany({
        data: input.photos.map((photo, position) => ({
          scheduledServiceResultId: result.id,
          storagePath: photo.storagePath,
          mimeType: photo.mimeType,
          position,
        })),
      });
    }
  }

  const withRelations = await tx.scheduledServiceResult.findUniqueOrThrow({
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
    const row = await this.prisma.scheduledServiceResult.findUnique({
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
