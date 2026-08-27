import { Controller, Get, Param, Query } from '@nestjs/common';
import { RequireActiveOrg, Session } from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { VehicleAvailabilityService } from '../../application/vehicle-availability.service';
import { CheckVehicleAvailabilityDto } from './dto/check-vehicle-availability.dto';

@RequireActiveOrg()
@Controller('vehicles')
export class VehicleAvailabilityController {
  constructor(
    private readonly vehicleAvailabilityService: VehicleAvailabilityService,
  ) {}

  @Get(':id/availability')
  checkAvailability(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Query() query: CheckVehicleAvailabilityDto,
  ) {
    return this.vehicleAvailabilityService.checkAvailability({
      organizationId: session.session.activeOrganizationId!,
      vehicleId: id,
      date: query.date,
      estimatedNewLoad: query.estimatedLoad,
      pickupTime: query.pickupTime,
      durationMinutes: query.durationMinutes,
    });
  }
}
