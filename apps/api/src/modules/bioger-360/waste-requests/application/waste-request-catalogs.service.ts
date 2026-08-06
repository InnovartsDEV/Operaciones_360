import { Injectable, NotFoundException } from '@nestjs/common';
import { WASTE_REQUEST_CATALOG_CODES } from '@repo/shared';
import { ParametersService } from '../../../parameters/application/parameters.service';
import { ParameterTypesService } from '../../../parameters/application/parameter-types.service';

// Assembles exactly the catalogs the CU-01 form needs (and nothing else
// about the org's parameter configuration) — used by the public,
// unauthenticated controller in place of the generic /api/parameters
// endpoint, which requires a session.
@Injectable()
export class WasteRequestCatalogsService {
  constructor(
    private readonly parameterTypesService: ParameterTypesService,
    private readonly parametersService: ParametersService,
  ) {}

  async forOrganization(organizationId: string) {
    const types = await this.parameterTypesService.findAll(organizationId);
    const entries = await Promise.all(
      Object.entries(WASTE_REQUEST_CATALOG_CODES).map(async ([key, code]) => {
        const type = types.find((t) => t.code === code);
        const parameters = type
          ? await this.parametersService.findAll(organizationId, type.id)
          : [];
        return [key, parameters.filter((p) => p.active)] as const;
      }),
    );
    return Object.fromEntries(entries) as Record<
      keyof typeof WASTE_REQUEST_CATALOG_CODES,
      Awaited<ReturnType<ParametersService['findAll']>>
    >;
  }

  async documentTypeCode(
    organizationId: string,
    parameterId: string,
  ): Promise<string | null> {
    const catalogs = await this.forOrganization(organizationId);
    return (
      catalogs.documentType.find((p) => p.id === parameterId)?.code ?? null
    );
  }

  async requiredDocumentCodes(organizationId: string): Promise<string[]> {
    const catalogs = await this.forOrganization(organizationId);
    return catalogs.requiredDocument.map((p) => p.code);
  }

  async assertDocumentKind(
    organizationId: string,
    documentKind: string,
  ): Promise<void> {
    const codes = await this.requiredDocumentCodes(organizationId);
    if (!codes.includes(documentKind)) {
      throw new NotFoundException(
        `Tipo de documento no válido: ${documentKind}`,
      );
    }
  }
}
