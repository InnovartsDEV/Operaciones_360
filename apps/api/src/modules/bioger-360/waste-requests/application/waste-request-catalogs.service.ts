import { Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { WASTE_REQUEST_CATALOG_CODES } from '@repo/shared';
import type { ParameterType } from '../../../parameters/domain/entities/parameter-type.entity';
import { ParametersService } from '../../../parameters/application/parameters.service';
import { ParameterTypesService } from '../../../parameters/application/parameter-types.service';

@Injectable()
export class WasteRequestCatalogsService {
  constructor(
    private readonly parameterTypesService: ParameterTypesService,
    private readonly parametersService: ParametersService,
    private readonly config: ConfigService,
  ) {}

  private resolveFileAttributes<
    T extends { id: string; attributes: Record<string, unknown> },
  >(parameter: T, type: ParameterType): T {
    const fileAttributes = type.attributeDefinitions.filter(
      (attr) => attr.type === 'FILE',
    );
    if (fileAttributes.length === 0) return parameter;

    const apiBase =
      this.config.get<string>('BETTER_AUTH_URL') ?? 'http://localhost:3000';
    const attributes = { ...parameter.attributes };
    for (const attr of fileAttributes) {
      const storagePath = attributes[attr.name];
      if (typeof storagePath === 'string' && storagePath) {
        attributes[attr.name] =
          `${apiBase}/api/public/form-templates/${parameter.id}/download`;
      }
    }
    return { ...parameter, attributes };
  }

  async forOrganization(organizationId: string) {
    const types = await this.parameterTypesService.findAll(organizationId);
    const entries = await Promise.all(
      Object.entries(WASTE_REQUEST_CATALOG_CODES).map(async ([key, code]) => {
        const type = types.find((t) => t.code === code);
        const parameters = type
          ? await this.parametersService.findAll(organizationId, type.id)
          : [];
        const active = parameters.filter((p) => p.active);
        return [
          key,
          type
            ? active.map((p) => this.resolveFileAttributes(p, type))
            : active,
        ] as const;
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
    return catalogs.requiredDocument
      .filter(
        (p) =>
          (p.attributes as { requiredAtIntake?: boolean })?.requiredAtIntake !==
          false,
      )
      .map((p) => p.code);
  }

  async documentKindCodes(organizationId: string): Promise<string[]> {
    const catalogs = await this.forOrganization(organizationId);
    return catalogs.requiredDocument.map((p) => p.code);
  }

  async assertDocumentKind(
    organizationId: string,
    documentKind: string,
  ): Promise<void> {
    const codes = await this.documentKindCodes(organizationId);
    if (!codes.includes(documentKind)) {
      throw new NotFoundException(
        `Tipo de documento no válido: ${documentKind}`,
      );
    }
  }
}
