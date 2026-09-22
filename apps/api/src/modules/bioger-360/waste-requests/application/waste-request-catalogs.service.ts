import { Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { WASTE_REQUEST_CATALOG_CODES } from '@repo/shared';
import type { Parameter } from '../../../parameters/domain/entities/parameter.entity';
import type { ParameterType } from '../../../parameters/domain/entities/parameter-type.entity';
import { ParametersService } from '../../../parameters/application/parameters.service';
import { ParameterTypesService } from '../../../parameters/application/parameter-types.service';
import { mimeTypeForPath } from '../../../../common/storage/mime-types';

export type WasteRequestCatalogs = Record<
  keyof typeof WASTE_REQUEST_CATALOG_CODES,
  Parameter[]
>;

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
        attributes[`${attr.name}MimeType`] = mimeTypeForPath(storagePath);
        attributes[attr.name] =
          `${apiBase}/api/public/form-templates/${parameter.id}/download`;
      }
    }
    return { ...parameter, attributes };
  }

  async forOrganization(organizationId: string): Promise<WasteRequestCatalogs> {
    const types = await this.parameterTypesService.findAll(organizationId);
    const relevantTypeIds = Object.values(WASTE_REQUEST_CATALOG_CODES)
      .map((code) => types.find((t) => t.code === code)?.id)
      .filter((id): id is string => !!id);
    const parameters = await this.parametersService.findAllByTypeIds(
      organizationId,
      relevantTypeIds,
    );
    const parametersByTypeId = new Map<string, Parameter[]>();
    for (const parameter of parameters) {
      const bucket = parametersByTypeId.get(parameter.parameterTypeId);
      if (bucket) bucket.push(parameter);
      else parametersByTypeId.set(parameter.parameterTypeId, [parameter]);
    }

    const entries = Object.entries(WASTE_REQUEST_CATALOG_CODES).map(
      ([key, code]) => {
        const type = types.find((t) => t.code === code);
        const active = (
          (type ? parametersByTypeId.get(type.id) : undefined) ?? []
        ).filter((p) => p.active);
        return [
          key,
          type
            ? active.map((p) => this.resolveFileAttributes(p, type))
            : active,
        ] as const;
      },
    );
    return Object.fromEntries(entries) as WasteRequestCatalogs;
  }

  documentTypeCode(
    catalogs: WasteRequestCatalogs,
    parameterId: string,
  ): string | null {
    return (
      catalogs.documentType.find((p) => p.id === parameterId)?.code ?? null
    );
  }

  requiredDocumentCodes(catalogs: WasteRequestCatalogs): string[] {
    return catalogs.requiredDocument
      .filter(
        (p) =>
          (p.attributes as { requiredAtIntake?: boolean })?.requiredAtIntake !==
          false,
      )
      .map((p) => p.code);
  }

  documentKindCodes(catalogs: WasteRequestCatalogs): string[] {
    return catalogs.requiredDocument.map((p) => p.code);
  }

  assertDocumentKind(
    catalogs: WasteRequestCatalogs,
    documentKind: string,
  ): void {
    const codes = this.documentKindCodes(catalogs);
    if (!codes.includes(documentKind)) {
      throw new NotFoundException(
        `Tipo de documento no válido: ${documentKind}`,
      );
    }
  }

  documentMaxFiles(
    catalogs: WasteRequestCatalogs,
    documentKind: string,
  ): number {
    const attributes = catalogs.requiredDocument.find(
      (p) => p.code === documentKind,
    )?.attributes as { maxFiles?: unknown } | undefined;
    const value = Number(attributes?.maxFiles);
    return Number.isInteger(value) && value > 0 ? value : 1;
  }

  requiredQuoteDocumentCodes(catalogs: WasteRequestCatalogs): string[] {
    return catalogs.requiredQuoteDocument.map((p) => p.code);
  }

  optionalQuoteDocumentCodes(catalogs: WasteRequestCatalogs): string[] {
    return catalogs.requiredDocument
      .filter(
        (p) =>
          (p.attributes as { visibleInQuote?: boolean })?.visibleInQuote ===
          true,
      )
      .map((p) => p.code);
  }

  assertQuoteDocumentKind(
    catalogs: WasteRequestCatalogs,
    documentKind: string,
  ): void {
    const codes = [
      ...this.requiredQuoteDocumentCodes(catalogs),
      ...this.optionalQuoteDocumentCodes(catalogs),
    ];
    if (!codes.includes(documentKind)) {
      throw new NotFoundException(
        `Tipo de documento no válido: ${documentKind}`,
      );
    }
  }

  quoteDocumentMaxFiles(
    catalogs: WasteRequestCatalogs,
    documentKind: string,
  ): number {
    const attributes = (
      catalogs.requiredQuoteDocument.find((p) => p.code === documentKind) ??
      catalogs.requiredDocument.find((p) => p.code === documentKind)
    )?.attributes as { maxFiles?: unknown } | undefined;
    const value = Number(attributes?.maxFiles);
    return Number.isInteger(value) && value > 0 ? value : 1;
  }

  signableDocumentCodes(catalogs: WasteRequestCatalogs): string[] {
    return catalogs.signableDocument.map((p) => p.code);
  }

  assertSignableDocumentKind(
    catalogs: WasteRequestCatalogs,
    documentKind: string,
  ): void {
    const codes = this.signableDocumentCodes(catalogs);
    if (!codes.includes(documentKind)) {
      throw new NotFoundException(
        `Tipo de documento no válido: ${documentKind}`,
      );
    }
  }

  signableDocumentMaxFiles(
    catalogs: WasteRequestCatalogs,
    documentKind: string,
  ): number {
    const attributes = catalogs.signableDocument.find(
      (p) => p.code === documentKind,
    )?.attributes as { maxFiles?: unknown } | undefined;
    const value = Number(attributes?.maxFiles);
    return Number.isInteger(value) && value > 0 ? value : 1;
  }
}
