import {
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  Patch,
  Post,
  Put,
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
import { SkipApiResponse } from '../../../../../common/decorators/skip-api-response.decorator';
import { contentDisposition } from '../../../../../common/http/content-disposition';
import {
  CLIENT_DIRECTORY_PORT,
  type ClientDirectoryPort,
} from '../../../domain/ports/client-directory.port';
import { FleetOwnerQueryDto } from '../../../fleets/fleet-owner-query.dto';
import { VehiclesService } from '../../application/vehicles.service';
import { VehicleDocumentsService } from '../../application/vehicle-documents.service';
import { VehicleTechnicalSheetService } from '../../application/vehicle-technical-sheet.service';
import { CreateVehicleDto } from './dto/create-vehicle.dto';
import { UpdateVehicleDto } from './dto/update-vehicle.dto';
import { SetVehicleActiveDto } from './dto/set-vehicle-active.dto';
import { VehicleCatalogsService } from '../../application/vehicle-catalogs.service';
import { streamFile } from '../../../../../common/http/stream-file';

@RequireActiveOrg()
@Controller('vehicles')
export class VehiclesController {
  constructor(
    private readonly vehiclesService: VehiclesService,
    private readonly vehicleDocuments: VehicleDocumentsService,
    private readonly technicalSheets: VehicleTechnicalSheetService,
    private readonly vehicleCatalogs: VehicleCatalogsService,
    @Inject(CLIENT_DIRECTORY_PORT)
    private readonly clientDirectory: ClientDirectoryPort,
  ) {}

  @Audited('Vehicle')
  @MemberHasPermission({ permissions: { vehicle: ['create'] } })
  @Post()
  async create(@Session() session: UserSession, @Body() dto: CreateVehicleDto) {
    const vehicle = await this.vehiclesService.create(
      session.session.activeOrganizationId!,
      dto,
    );
    return this.vehicleDocuments.toResponse(vehicle);
  }

  @Get()
  async findAll(
    @Session() session: UserSession,
    @Query() query: FleetOwnerQueryDto,
  ) {
    const vehicles = await this.vehiclesService.findAll(
      session.session.activeOrganizationId!,
      query.owner,
    );
    const clientIds = [
      ...new Set(vehicles.flatMap((v) => (v.clientId ? [v.clientId] : []))),
    ];
    const clientNames =
      clientIds.length > 0
        ? await this.clientDirectory.findClientNames(clientIds)
        : {};
    const responses = await this.vehicleDocuments.toResponses(
      vehicles,
      new Date(),
    );
    return responses.map((response) => ({
      ...response,
      clientName: response.clientId
        ? (clientNames[response.clientId] ?? null)
        : null,
    }));
  }

  @Get('catalogs')
  catalogs(@Session() session: UserSession) {
    return this.vehicleCatalogs.forOrganization(
      session.session.activeOrganizationId!,
    );
  }

  @Get(':id')
  async findOne(@Session() session: UserSession, @Param('id') id: string) {
    const vehicle = await this.vehiclesService.findOne(
      id,
      session.session.activeOrganizationId!,
    );
    return this.vehicleDocuments.toResponse(vehicle);
  }

  @Audited('Vehicle')
  @MemberHasPermission({ permissions: { vehicle: ['update'] } })
  @Patch(':id')
  async update(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: UpdateVehicleDto,
  ) {
    const vehicle = await this.vehiclesService.update(
      id,
      session.session.activeOrganizationId!,
      dto,
    );
    return this.vehicleDocuments.toResponse(vehicle);
  }

  @Audited('Vehicle')
  @MemberHasPermission({ permissions: { vehicle: ['delete'] } })
  @Delete(':id')
  async remove(@Session() session: UserSession, @Param('id') id: string) {
    const vehicle = await this.vehiclesService.remove(
      id,
      session.session.activeOrganizationId!,
    );
    return this.vehicleDocuments.toResponse(vehicle);
  }

  @Audited('Vehicle')
  @MemberHasPermission({ permissions: { vehicle: ['toggleActive'] } })
  @Patch(':id/active')
  async setActive(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: SetVehicleActiveDto,
  ) {
    const vehicle = await this.vehiclesService.setActive(
      id,
      session.session.activeOrganizationId!,
      dto.isActive,
    );
    return this.vehicleDocuments.toResponse(vehicle);
  }

  @Audited('Vehicle')
  @MemberHasPermission({ permissions: { vehicle: ['update'] } })
  @Post(':id/documents/:type')
  @UseInterceptors(FileInterceptor('file'))
  async uploadDocument(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Param('type') type: string,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body() body: { expiresAt?: unknown },
  ) {
    const vehicle = await this.vehicleDocuments.upload({
      vehicleId: id,
      organizationId: session.session.activeOrganizationId!,
      type,
      file,
      expiresAt: body?.expiresAt,
      uploadedBy: 'STAFF',
      userId: session.user.id,
    });
    return this.vehicleDocuments.toResponse(vehicle);
  }

  @SkipApiResponse()
  @Get(':id/documents/:type/file')
  async documentFile(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Param('type') type: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { absolutePath, mimeType, fileName } =
      await this.vehicleDocuments.resolveFile(
        id,
        session.session.activeOrganizationId!,
        type,
      );
    res.set({
      'Content-Type': mimeType,
      'Content-Disposition': contentDisposition('inline', fileName),
    });
    return streamFile(absolutePath);
  }

  @Audited('Vehicle')
  @MemberHasPermission({ permissions: { vehicle: ['update'] } })
  @Delete(':id/documents/:type')
  async removeDocument(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Param('type') type: string,
  ) {
    const vehicle = await this.vehicleDocuments.remove(
      id,
      session.session.activeOrganizationId!,
      type,
    );
    return this.vehicleDocuments.toResponse(vehicle);
  }

  @Get(':id/technical-sheet')
  technicalSheet(@Session() session: UserSession, @Param('id') id: string) {
    return this.technicalSheets.find(id, session.session.activeOrganizationId!);
  }

  @Audited('VehicleTechnicalSheet', { model: null })
  @MemberHasPermission({ permissions: { vehicle: ['update'] } })
  @Put(':id/technical-sheet')
  @UseInterceptors(FileInterceptor('card'))
  saveTechnicalSheet(
    @Session() session: UserSession,
    @Param('id') id: string,
    @UploadedFile() card: Express.Multer.File | undefined,
    @Body() body: { data?: unknown },
  ) {
    return this.technicalSheets.save({
      vehicleId: id,
      organizationId: session.session.activeOrganizationId!,
      userId: session.user.id,
      data: body?.data,
      card,
    });
  }

  @SkipApiResponse()
  @Get(':id/technical-sheet/card')
  async technicalSheetCard(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { absolutePath, mimeType, fileName } =
      await this.technicalSheets.resolveCard(
        id,
        session.session.activeOrganizationId!,
      );
    res.set({
      'Content-Type': mimeType,
      'Content-Disposition': contentDisposition('inline', fileName),
    });
    return streamFile(absolutePath);
  }

  @Audited('VehicleTechnicalSheet', { model: null })
  @MemberHasPermission({ permissions: { vehicle: ['update'] } })
  @Delete(':id/technical-sheet/card')
  removeTechnicalSheetCard(
    @Session() session: UserSession,
    @Param('id') id: string,
  ) {
    return this.technicalSheets.removeCard(
      id,
      session.session.activeOrganizationId!,
      session.user.id,
    );
  }
}
