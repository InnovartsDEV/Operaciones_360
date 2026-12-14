import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  Patch,
  Post,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  MemberHasPermission,
  RequireActiveOrg,
  Session,
} from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import type { Response } from 'express';
import { Audited } from '../../../../core/audit/infrastructure/http/audited.decorator';
import { ApiResponseDto } from '../../../../../common/res/response';
import { SkipApiResponse } from '../../../../../common/decorators/skip-api-response.decorator';
import { WasteRequestsService } from '../../application/waste-requests.service';
import { WasteRequestDraftsService } from '../../application/waste-request-drafts.service';
import { WasteRequestDocumentsService } from '../../application/waste-request-documents.service';
import { WasteRequestCatalogsService } from '../../application/waste-request-catalogs.service';
import type { WasteRequestClientStatus } from '../../domain/ports/waste-request.repository.port';
import {
  AddWasteRequestVehicleDto,
  CancelWasteRequestVehicleDto,
  CancelDeliveryWindowDto,
  CloseWasteRequestDto,
  UpdateDeliveryWindowDto,
  UpdateWasteRequestVehicleDto,
  AssignWasteRequestMemberDto,
  CarteraDecisionDto,
  CreateInternalWasteRequestDto,
  CreateWasteRequestDraftDto,
  CreateWasteRequestDto,
  GenerateQuoteDto,
  RescheduleClientDeliveryDto,
  ScheduleWasteRequestDto,
  SetWasteRequestAxleConfigurationDto,
  SetWasteRequestTripsDto,
  UpdateWasteRequestDto,
  UpdateWasteRequestStatusDto,
  WasteRequestPrecheckDto,
  ApplyOrderTransitionDto,
  MarkOrderRequirementDto,
} from './dto/create-waste-request.dto';
import { VehiclesAvailabilityQueryDto } from './dto/vehicles-availability-query.dto';
import { OrderRequirements } from '../../../order-workflow/application/order-requirements.service';
import { RequiresModule } from '../../../../../common/decorators/requires-module.decorator';

@RequireActiveOrg()
@RequiresModule('ORDERS')
@Controller('orders')
export class WasteRequestsController {
  constructor(
    private readonly wasteRequestsService: WasteRequestsService,
    private readonly draftsService: WasteRequestDraftsService,
    private readonly documentsService: WasteRequestDocumentsService,
    private readonly catalogsService: WasteRequestCatalogsService,
    private readonly orderRequirements: OrderRequirements,
  ) {}

  @MemberHasPermission({ permissions: { wasteRequest: ['create'] } })
  @Post('precheck')
  precheck(
    @Session() session: UserSession,
    @Body() dto: WasteRequestPrecheckDto,
  ) {
    return this.wasteRequestsService.precheck(
      session.session.activeOrganizationId!,
      dto.clientId,
    );
  }

  @Audited('WasteRequestDraft')
  @MemberHasPermission({ permissions: { wasteRequest: ['create'] } })
  @Post('drafts')
  createDraft(
    @Session() session: UserSession,
    @Body() dto: CreateWasteRequestDraftDto,
  ) {
    return this.draftsService.create(
      session.session.activeOrganizationId!,
      'INTERNAL',
      dto.clientId,
      session.user.id,
    );
  }

  @Audited('WasteRequestDocument')
  @MemberHasPermission({ permissions: { wasteRequest: ['create'] } })
  @Post('drafts/:draftId/documents')
  @UseInterceptors(FileInterceptor('file'))
  uploadDraftDocument(
    @Session() session: UserSession,
    @Param('draftId') draftId: string,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body('documentKind') documentKind?: string,
  ) {
    return this.documentsService.uploadForDraft(
      draftId,
      session.session.activeOrganizationId!,
      'INTERNAL',
      documentKind,
      file,
      session.user.id,
    );
  }

  @MemberHasPermission({ permissions: { wasteRequest: ['create'] } })
  @Get('drafts/:draftId/documents')
  listDraftDocuments(
    @Session() session: UserSession,
    @Param('draftId') draftId: string,
  ) {
    return this.draftsService.listDocuments(
      draftId,
      session.session.activeOrganizationId!,
      'INTERNAL',
      session.user.id,
    );
  }

  @Audited('WasteRequestDocument')
  @MemberHasPermission({ permissions: { wasteRequest: ['create'] } })
  @Delete('drafts/:draftId/documents/:documentId')
  deleteDraftDocument(
    @Session() session: UserSession,
    @Param('draftId') draftId: string,
    @Param('documentId') documentId: string,
  ) {
    return this.draftsService.deleteDocument(
      draftId,
      documentId,
      session.session.activeOrganizationId!,
      'INTERNAL',
      session.user.id,
    );
  }

  @Audited('WasteRequest')
  @MemberHasPermission({ permissions: { wasteRequest: ['create'] } })
  @Post('drafts/:draftId/submit')
  submitDraft(
    @Session() session: UserSession,
    @Param('draftId') draftId: string,
    @Body() dto: CreateWasteRequestDto,
  ) {
    return this.wasteRequestsService.submit(
      session.session.activeOrganizationId!,
      'INTERNAL',
      draftId,
      dto,
      session.user.id,
    );
  }

  @Audited('WasteRequest')
  @MemberHasPermission({ permissions: { wasteRequest: ['create'] } })
  @Post()
  create(
    @Session() session: UserSession,
    @Body() dto: CreateInternalWasteRequestDto,
  ) {
    const { clientId, ...input } = dto;
    return this.wasteRequestsService.create(
      session.session.activeOrganizationId!,
      'INTERNAL',
      clientId,
      input,
      session.user.id,
    );
  }

  @MemberHasPermission({ permissions: { wasteRequest: ['read'] } })
  @Get()
  findAll(
    @Session() session: UserSession,
    @Query('status') status?: string,
    @Query('search') search?: string,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
    @Query('clientId') clientId?: string,
    @Query('treatmentId') treatmentId?: string,
    @Query('wasteTypeId') wasteTypeId?: string,
    @Query('clientStatus') clientStatus?: WasteRequestClientStatus,
    @Query('assignedMemberId') assignedMemberId?: string,
    @Query('overdue') overdue?: string,
    @Query('readyToClose') readyToClose?: string,
    @Query('requiresTransport') requiresTransport?: string,
  ) {
    if (
      requiresTransport !== undefined &&
      requiresTransport !== 'true' &&
      requiresTransport !== 'false'
    ) {
      throw new BadRequestException('requiresTransport debe ser true o false.');
    }
    if (overdue !== undefined && overdue !== 'true' && overdue !== 'false') {
      throw new BadRequestException('overdue debe ser true o false.');
    }
    if (
      readyToClose !== undefined &&
      readyToClose !== 'true' &&
      readyToClose !== 'false'
    ) {
      throw new BadRequestException('readyToClose debe ser true o false.');
    }
    return this.wasteRequestsService.findAll(
      session.session.activeOrganizationId!,
      status,
      search,
      limit ? Number(limit) : undefined,
      offset ? Number(offset) : undefined,
      clientId,
      treatmentId,
      wasteTypeId,
      clientStatus,
      assignedMemberId,
      overdue === undefined ? undefined : overdue === 'true',
      readyToClose === undefined ? undefined : readyToClose === 'true',
      requiresTransport === undefined
        ? undefined
        : requiresTransport === 'true',
    );
  }

  @MemberHasPermission({ permissions: { wasteRequest: ['read'] } })
  @Get('catalogs')
  catalogs(@Session() session: UserSession) {
    return this.catalogsService.forOrganization(
      session.session.activeOrganizationId!,
    );
  }

  @MemberHasPermission({ permissions: { wasteRequest: ['create'] } })
  @Get('catalogs/by-waste-type')
  catalogByWasteType(
    @Session() session: UserSession,
    @Query('wasteTypeId') wasteTypeId: string,
    @Query('clientId') clientId: string,
  ) {
    return this.wasteRequestsService.findCatalogByWasteType(
      session.session.activeOrganizationId!,
      wasteTypeId,
      clientId,
    );
  }

  @SkipApiResponse()
  @MemberHasPermission({ permissions: { wasteRequest: ['export'] } })
  @Get('export')
  async exportCsv(
    @Session() session: UserSession,
    @Res({ passthrough: true }) res: Response,
    @Query('status') status?: string,
    @Query('search') search?: string,
  ) {
    const csv = await this.wasteRequestsService.exportCsv(
      session.session.activeOrganizationId!,
      status,
      search,
    );
    res.set({
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="solicitudes-${Date.now()}.csv"`,
    });
    return csv;
  }

  @MemberHasPermission({ permissions: { wasteRequest: ['read'] } })
  @Get('workflow')
  workflowStages(@Session() session: UserSession) {
    return this.wasteRequestsService.workflowStages(
      session.session.activeOrganizationId!,
    );
  }

  @MemberHasPermission({ permissions: { reports: ['read'] } })
  @Get('reports/summary')
  reportsSummary(@Session() session: UserSession) {
    return this.wasteRequestsService.getReportsSummary(
      session.session.activeOrganizationId!,
    );
  }

  @MemberHasPermission({ permissions: { wasteRequest: ['read'] } })
  @Get(':id')
  findOne(@Session() session: UserSession, @Param('id') id: string) {
    return this.wasteRequestsService.findOneWithProgress(
      id,
      session.session.activeOrganizationId!,
    );
  }

  @Audited('WasteRequest')
  @MemberHasPermission({ permissions: { wasteRequest: ['update'] } })
  @Patch(':id')
  update(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: UpdateWasteRequestDto,
  ) {
    return this.wasteRequestsService.update(
      session.session.activeOrganizationId!,
      id,
      dto,
      session.user.id,
    );
  }

  @Audited('WasteRequest')
  @MemberHasPermission({ permissions: { wasteRequest: ['delete'] } })
  @Delete(':id')
  remove(@Session() session: UserSession, @Param('id') id: string) {
    return this.wasteRequestsService.remove(
      id,
      session.session.activeOrganizationId!,
    );
  }

  @Audited('WasteRequest')
  @MemberHasPermission({ permissions: { wasteRequest: ['validateClient'] } })
  @Patch(':id/revalidate-client')
  revalidateClient(@Session() session: UserSession, @Param('id') id: string) {
    return this.wasteRequestsService.revalidateClient(
      id,
      session.session.activeOrganizationId!,
      session.user.id,
    );
  }

  @Audited('WasteRequest')
  @MemberHasPermission({ permissions: { wasteRequest: ['update'] } })
  @Patch(':id/confirm-scheduling')
  async confirmScheduling(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: ScheduleWasteRequestDto,
  ) {
    const { wasteRequest, notification } =
      await this.wasteRequestsService.confirmScheduling(
        id,
        session.session.activeOrganizationId!,
        dto,
      );
    return ApiResponseDto.ok(wasteRequest, 'OK', { notification });
  }

  @Audited('WasteRequest')
  @MemberHasPermission({ permissions: { wasteRequest: ['update'] } })
  @Post(':id/vehicles')
  async addVehicle(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: AddWasteRequestVehicleDto,
  ) {
    const { wasteRequest, notification } =
      await this.wasteRequestsService.addVehicle(
        id,
        session.session.activeOrganizationId!,
        dto,
      );
    return ApiResponseDto.ok(wasteRequest, 'OK', { notification });
  }

  @Audited('WasteRequest')
  @MemberHasPermission({ permissions: { wasteRequest: ['update'] } })
  @Patch(':id/vehicles/:serviceId')
  async rescheduleVehicle(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Param('serviceId') serviceId: string,
    @Body() dto: UpdateWasteRequestVehicleDto,
  ) {
    const { wasteRequest, notification } =
      await this.wasteRequestsService.rescheduleVehicle(
        id,
        session.session.activeOrganizationId!,
        serviceId,
        dto,
      );
    return ApiResponseDto.ok(wasteRequest, 'OK', { notification });
  }

  @Audited('WasteRequest')
  @MemberHasPermission({ permissions: { wasteRequest: ['update'] } })
  @Post(':id/vehicles/:serviceId/cancel')
  cancelVehicle(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Param('serviceId') serviceId: string,
    @Body() dto: CancelWasteRequestVehicleDto,
  ) {
    return this.wasteRequestsService.cancelVehicle(
      id,
      session.session.activeOrganizationId!,
      serviceId,
      dto.reason,
    );
  }

  @Audited('WasteRequest')
  @MemberHasPermission({ permissions: { wasteRequest: ['update'] } })
  @Patch(':id/delivery')
  rescheduleDelivery(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: RescheduleClientDeliveryDto,
  ) {
    return this.wasteRequestsService.rescheduleDelivery(
      id,
      session.session.activeOrganizationId!,
      dto,
    );
  }

  @Audited('WasteRequest')
  @MemberHasPermission({ permissions: { wasteRequest: ['update'] } })
  @Patch(':id/delivery-windows/:windowId')
  updateDeliveryWindow(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Param('windowId') windowId: string,
    @Body() dto: UpdateDeliveryWindowDto,
  ) {
    return this.wasteRequestsService.updateDeliveryWindow(
      id,
      session.session.activeOrganizationId!,
      windowId,
      dto,
      session.user.id,
    );
  }

  @Audited('WasteRequest')
  @MemberHasPermission({ permissions: { wasteRequest: ['update'] } })
  @Post(':id/delivery-windows/:windowId/cancel')
  cancelDeliveryWindow(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Param('windowId') windowId: string,
    @Body() dto: CancelDeliveryWindowDto,
  ) {
    return this.wasteRequestsService.cancelDeliveryWindow(
      id,
      session.session.activeOrganizationId!,
      windowId,
      dto.reason,
      session.user.id,
    );
  }

  @MemberHasPermission({ permissions: { wasteRequest: ['update'] } })
  @Get(':id/vehicles-availability')
  listVehicleAvailability(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Query() query: VehiclesAvailabilityQueryDto,
  ) {
    return this.wasteRequestsService.listVehicleAvailability(
      id,
      session.session.activeOrganizationId!,
      query.date,
      query.pickupTime,
      query.serviceId,
    );
  }

  @MemberHasPermission({ permissions: { wasteRequest: ['update'] } })
  @Get(':id/vehicle-availability')
  checkVehicleAvailability(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Query('vehicleId') vehicleId: string,
    @Query('date') date: string,
    @Query('pickupTime') pickupTime?: string,
    @Query('serviceId') serviceId?: string,
  ) {
    return this.wasteRequestsService.checkVehicleAvailability(
      id,
      session.session.activeOrganizationId!,
      vehicleId,
      date,
      pickupTime,
      serviceId,
    );
  }

  @MemberHasPermission({ permissions: { wasteRequest: ['update'] } })
  @Get(':id/cartera-status')
  checkCarteraForScheduling(
    @Session() session: UserSession,
    @Param('id') id: string,
  ) {
    return this.wasteRequestsService.checkCarteraForScheduling(
      id,
      session.session.activeOrganizationId!,
    );
  }

  @MemberHasPermission({ permissions: { wasteRequest: ['update'] } })
  @Post(':id/refresh-cartera')
  refreshCartera(@Session() session: UserSession, @Param('id') id: string) {
    return this.wasteRequestsService.refreshCartera(
      id,
      session.session.activeOrganizationId!,
    );
  }

  @Audited('WasteRequest')
  @MemberHasPermission({ permissions: { wasteRequest: ['update'] } })
  @Patch(':id/trips')
  setTrips(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: SetWasteRequestTripsDto,
  ) {
    return this.wasteRequestsService.setQuoteTrips(
      id,
      session.session.activeOrganizationId!,
      dto.trips,
    );
  }

  @Audited('WasteRequest')
  @MemberHasPermission({ permissions: { wasteRequest: ['update'] } })
  @Patch(':id/axle-configuration')
  setAxleConfiguration(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: SetWasteRequestAxleConfigurationDto,
  ) {
    return this.wasteRequestsService.setQuoteAxleConfiguration(
      id,
      session.session.activeOrganizationId!,
      dto.axleConfigurationId,
    );
  }

  @Audited('WasteRequest')
  @MemberHasPermission({ permissions: { wasteRequest: ['update'] } })
  @Post(':id/refresh-tariffs')
  refreshTariffs(@Session() session: UserSession, @Param('id') id: string) {
    return this.wasteRequestsService.refreshQuoteTariffs(
      id,
      session.session.activeOrganizationId!,
    );
  }

  @Audited('WasteRequest')
  @MemberHasPermission({ permissions: { wasteRequest: ['decideCartera'] } })
  @Patch(':id/cartera-decision')
  decideCartera(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: CarteraDecisionDto,
  ) {
    return this.wasteRequestsService.decideCartera(
      id,
      session.session.activeOrganizationId!,
      dto,
      session.user.id,
    );
  }

  @RequiresModule('QUOTES')
  @MemberHasPermission({ permissions: { wasteRequest: ['update'] } })
  @Post(':id/quote/preview')
  previewQuote(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: GenerateQuoteDto,
  ) {
    return this.wasteRequestsService.previewQuote(
      id,
      session.session.activeOrganizationId!,
      dto,
      session.user.id,
    );
  }

  @Audited('WasteRequest')
  @RequiresModule('QUOTES')
  @MemberHasPermission({ permissions: { wasteRequest: ['update'] } })
  @Patch(':id/quote')
  generateQuote(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: GenerateQuoteDto,
  ) {
    return this.wasteRequestsService.generateQuote(
      id,
      session.session.activeOrganizationId!,
      dto,
      session.user.id,
    );
  }

  @Audited('WasteRequest')
  @MemberHasPermission({ permissions: { wasteRequest: ['update'] } })
  @Post(':id/close')
  close(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: CloseWasteRequestDto,
  ) {
    return this.wasteRequestsService.closeManually(
      id,
      session.session.activeOrganizationId!,
      dto.reason,
      session.user.id,
    );
  }

  @MemberHasPermission({ permissions: { wasteRequest: ['read'] } })
  @Get(':id/history')
  statusHistory(@Session() session: UserSession, @Param('id') id: string) {
    return this.wasteRequestsService.statusHistory(
      id,
      session.session.activeOrganizationId!,
    );
  }

  @MemberHasPermission({ permissions: { wasteRequest: ['read'] } })
  @Get(':id/transitions')
  workflowView(@Session() session: UserSession, @Param('id') id: string) {
    return this.wasteRequestsService.workflowView(
      id,
      session.session.activeOrganizationId!,
      session.user.id,
    );
  }

  @Audited('WasteRequest')
  @MemberHasPermission({ permissions: { wasteRequest: ['update'] } })
  @Post(':id/transitions')
  applyAction(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: ApplyOrderTransitionDto,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.wasteRequestsService.applyAction(
      id,
      session.session.activeOrganizationId!,
      dto,
      session.user.id,
      idempotencyKey,
    );
  }

  @Audited('WasteRequest')
  @MemberHasPermission({ permissions: { wasteRequest: ['update'] } })
  @Post(':id/requirements/:code')
  async markRequirement(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Param('code') code: string,
    @Body() dto: MarkOrderRequirementDto,
  ) {
    const organizationId = session.session.activeOrganizationId!;
    const order = await this.wasteRequestsService.findOne(id, organizationId);
    await this.orderRequirements.mark(
      order,
      code,
      session.user.id,
      dto.note ?? null,
    );
    return this.wasteRequestsService.workflowView(
      id,
      organizationId,
      session.user.id,
    );
  }

  @Audited('WasteRequest')
  @MemberHasPermission({ permissions: { wasteRequest: ['update'] } })
  @Delete(':id/requirements/:code')
  async unmarkRequirement(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Param('code') code: string,
  ) {
    const organizationId = session.session.activeOrganizationId!;
    const order = await this.wasteRequestsService.findOne(id, organizationId);
    await this.orderRequirements.unmark(order, code, session.user.id);
    return this.wasteRequestsService.workflowView(
      id,
      organizationId,
      session.user.id,
    );
  }

  @Audited('WasteRequest')
  @MemberHasPermission({ permissions: { wasteRequest: ['update'] } })
  @Patch(':id/status')
  changeStatus(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: UpdateWasteRequestStatusDto,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.wasteRequestsService.changeStatus(
      id,
      session.session.activeOrganizationId!,
      dto,
      session.user.id,
      idempotencyKey,
    );
  }

  @Audited('WasteRequest')
  @MemberHasPermission({ permissions: { wasteRequest: ['assignMember'] } })
  @Patch(':id/assignee')
  assignMember(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: AssignWasteRequestMemberDto,
  ) {
    return this.wasteRequestsService.assignMember(
      id,
      session.session.activeOrganizationId!,
      dto,
    );
  }
}
