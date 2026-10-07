import { randomUUID } from 'node:crypto';
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  MemberHasPermission,
  RequireActiveOrg,
  Session,
} from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { Audited } from '../../../../audit/infrastructure/http/audited.decorator';
import { ApiResponseDto } from '../../../../../common/res/response';
import { ScheduledServicesService } from '../../application/scheduled-services.service';
import { ClientWasteTypesQueryDto } from './dto/client-waste-types-query.dto';
import { CreateScheduledServiceDto } from './dto/create-scheduled-service.dto';
import { UpdateScheduledServiceDto } from './dto/update-scheduled-service.dto';
import { UpdateScheduledServiceStatusDto } from './dto/update-scheduled-service-status.dto';
import { UpdateScheduledServicePriorityDto } from './dto/update-scheduled-service-priority.dto';
import { RecordScheduledServiceResultDto } from './dto/record-scheduled-service-result.dto';
import { NATIVE_EXTERNAL_ID_PREFIX } from '../../../domain/external-request-id';

@RequireActiveOrg()
@Controller('scheduled-services')
export class ScheduledServicesController {
  constructor(
    private readonly scheduledServicesService: ScheduledServicesService,
  ) {}

  @MemberHasPermission({ permissions: { scheduledService: ['create'] } })
  @Get('client-waste-types')
  findClientWasteTypes(
    @Session() session: UserSession,
    @Query() query: ClientWasteTypesQueryDto,
  ) {
    return this.scheduledServicesService.findClientWasteTypes(
      session.session.activeOrganizationId!,
      query.clientId,
      query.serviceDate,
    );
  }

  @Audited('ScheduledService')
  @MemberHasPermission({ permissions: { scheduledService: ['create'] } })
  @Post()
  async create(
    @Session() session: UserSession,
    @Body() dto: CreateScheduledServiceDto,
  ) {
    const { service, notification } =
      await this.scheduledServicesService.scheduleAdHoc({
        organizationId: session.session.activeOrganizationId!,
        externalRequestId: `${NATIVE_EXTERNAL_ID_PREFIX}${randomUUID()}`,
        vehicleId: dto.vehicleId,
        clientId: dto.clientId ?? null,
        serviceDate: dto.serviceDate,
        pickupTime: dto.pickupTime,
        durationMinutes: dto.durationMinutes,
        driverId: dto.driverId ?? null,
        driverName: dto.driverName ?? null,
        label: dto.label ?? null,
        estimatedLoad: dto.estimatedLoad,
        notificationEmail: dto.notificationEmail ?? null,
        priority: dto.priority,
        crew: dto.crew,
        wasteTypeIds: dto.wasteTypeIds,
      });
    return ApiResponseDto.ok(service, 'OK', { notification });
  }

  @Audited('ScheduledService')
  @MemberHasPermission({ permissions: { scheduledService: ['update'] } })
  @Patch(':id')
  async update(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: UpdateScheduledServiceDto,
  ) {
    const { service, notification } =
      await this.scheduledServicesService.update(
        id,
        session.session.activeOrganizationId!,
        dto,
      );
    return ApiResponseDto.ok(service, 'OK', { notification });
  }

  @Audited('ScheduledService')
  @MemberHasPermission({ permissions: { scheduledService: ['delete'] } })
  @Delete(':id')
  cancel(@Session() session: UserSession, @Param('id') id: string) {
    return this.scheduledServicesService.cancelAdHoc(
      id,
      session.session.activeOrganizationId!,
    );
  }

  @Audited('ScheduledService')
  @MemberHasPermission({ permissions: { scheduledService: ['updateStatus'] } })
  @Patch(':id/status')
  updateStatus(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: UpdateScheduledServiceStatusDto,
  ) {
    return this.scheduledServicesService.updateStatus(
      id,
      session.session.activeOrganizationId!,
      dto.status,
    );
  }

  @Audited('ScheduledService')
  @MemberHasPermission({
    permissions: { scheduledService: ['updatePriority'] },
  })
  @Patch(':id/priority')
  updatePriority(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: UpdateScheduledServicePriorityDto,
  ) {
    return this.scheduledServicesService.updatePriority(
      id,
      session.session.activeOrganizationId!,
      dto.priority,
    );
  }

  @Audited('ScheduledService')
  @MemberHasPermission({
    permissions: { scheduledService: ['recordResult'] },
  })
  @Patch(':id/result')
  recordResult(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: RecordScheduledServiceResultDto,
  ) {
    return this.scheduledServicesService.recordResult(
      id,
      session.session.activeOrganizationId!,
      session.user.id,
      dto,
    );
  }
}
