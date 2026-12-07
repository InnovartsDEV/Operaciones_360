import { Injectable } from '@nestjs/common';
import { WASTE_REQUEST_CATALOG_CODES } from '@repo/shared';
import { ParametersService } from '../../../core/parameters/application/parameters.service';
import { ParameterTypesService } from '../../../core/parameters/application/parameter-types.service';
import { AxleConfigurationsService } from '../../../parameters/axle-configurations/application/axle-configurations.service';

@Injectable()
export class VehicleCatalogsService {
  constructor(
    private readonly parameterTypesService: ParameterTypesService,
    private readonly parametersService: ParametersService,
    private readonly axleConfigurationsService: AxleConfigurationsService,
  ) {}

  async forOrganization(organizationId: string) {
    const types = await this.parameterTypesService.findAll(organizationId);
    const vehicleType = types.find(
      (type) => type.code === WASTE_REQUEST_CATALOG_CODES.vehicleType,
    );
    const [parameters, axleConfiguration] = await Promise.all([
      vehicleType
        ? this.parametersService.findAllByTypeIds(organizationId, [
            vehicleType.id,
          ])
        : Promise.resolve([]),
      this.axleConfigurationsService.findActive(organizationId),
    ]);
    return {
      vehicleType: parameters.filter((parameter) => parameter.active),
      axleConfiguration,
    };
  }
}
