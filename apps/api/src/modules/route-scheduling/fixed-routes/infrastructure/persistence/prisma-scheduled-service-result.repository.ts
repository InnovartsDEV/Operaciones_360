import { Injectable } from '@nestjs/common';
import type {
  ScheduledServiceResult as PrismaScheduledServiceResult,
  ScheduledServiceDischarge as PrismaScheduledServiceDischarge,
} from '@prisma/client';
import { PrismaService } from '../../../../prisma/prisma.service';
import { ScheduledServiceResult } from '../../domain/entities/scheduled-service-result.entity';
import {
  RecordScheduledServiceResultInput,
  ScheduledServiceResultRepositoryPort,
} from '../../domain/ports/scheduled-service-result.repository.port';

type PrismaResultWithDischarges = PrismaScheduledServiceResult & {
  discharges: PrismaScheduledServiceDischarge[];
};

function toResult(row: PrismaResultWithDischarges): ScheduledServiceResult {
  return {
    ...row,
    executionResult:
      row.executionResult as ScheduledServiceResult['executionResult'],
    discharges: row.discharges.map((discharge) => ({
      id: discharge.id,
      wasteTypeId: discharge.wasteTypeId,
      quantity: discharge.quantity.toNumber(),
    })),
  };
}

@Injectable()
export class PrismaScheduledServiceResultRepository implements ScheduledServiceResultRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async findByScheduledServiceId(
    scheduledServiceId: string,
  ): Promise<ScheduledServiceResult | null> {
    const row = await this.prisma.scheduledServiceResult.findUnique({
      where: { scheduledServiceId },
      include: { discharges: true },
    });
    return row ? toResult(row) : null;
  }

  async upsert(
    input: RecordScheduledServiceResultInput,
  ): Promise<ScheduledServiceResult> {
    return this.prisma.$transaction(async (tx) => {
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

      const result = await tx.scheduledServiceResult.upsert({
        where: { scheduledServiceId: input.scheduledServiceId },
        create: {
          organizationId: input.organizationId,
          scheduledServiceId: input.scheduledServiceId,
          executionResult: input.executionResult,
          servicesAttendedCount: input.servicesAttendedCount,
          recordedAt: new Date(),
          recordedByMemberId,
        },
        update: {
          executionResult: input.executionResult,
          servicesAttendedCount: input.servicesAttendedCount,
          recordedAt: new Date(),
          recordedByMemberId,
        },
      });

      await tx.scheduledServiceDischarge.deleteMany({
        where: { scheduledServiceResultId: result.id },
      });
      if (input.discharges.length > 0) {
        await tx.scheduledServiceDischarge.createMany({
          data: input.discharges.map((discharge) => ({
            scheduledServiceResultId: result.id,
            wasteTypeId: discharge.wasteTypeId,
            quantity: discharge.quantity,
          })),
        });
      }

      const withDischarges = await tx.scheduledServiceResult.findUniqueOrThrow({
        where: { id: result.id },
        include: { discharges: true },
      });
      return toResult(withDischarges);
    });
  }
}
