import { Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  DOCUMENT_CATALOG_CODES,
  WASTE_REQUEST_CATALOG_CODES,
  type WasteRequestCatalogs as SharedWasteRequestCatalogs,
} from '@repo/shared';
import type { Parameter } from '../../../core/parameters/domain/entities/parameter.entity';
import type { ParameterType } from '../../../core/parameters/domain/entities/parameter-type.entity';
import { ParametersService } from '../../../core/parameters/application/parameters.service';
import { ParameterTypesService } from '../../../core/parameters/application/parameter-types.service';
import { AxleConfigurationsService } from '../../../parameters/axle-configurations/application/axle-configurations.service';
import { mimeTypeForPath } from '../../../../common/storage/mime-types';
import {
  DOCUMENT_SOURCE_TYPE_CODES,
  LEGACY_DOCUMENT_TYPE_CODES,
  deriveDocumentCatalogs,
} from './document-catalogs';

export type WasteRequestCatalogs = SharedWasteRequestCatalogs<Parameter>;

const BASE_CATALOG_CODES = {
  documentType: WASTE_REQUEST_CATALOG_CODES.documentType,
  measurementUnit: WASTE_REQUEST_CATALOG_CODES.measurementUnit,
  vehicleType: WASTE_REQUEST_CATALOG_CODES.vehicleType,
  pickupFrequency: WASTE_REQUEST_CATALOG_CODES.pickupFrequency,
} as const;

@Injectable()
export class WasteRequestCatalogsService {
  constructor(
    private readonly parameterTypesService: ParameterTypesService,
    private readonly parametersService: ParametersService,
    private readonly config: ConfigService,
    private readonly axleConfigurationsService: AxleConfigurationsService,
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
    const typeByCode = new Map<string, ParameterType>();
    for (const type of types) {
      if (!typeByCode.has(type.code)) typeByCode.set(type.code, type);
    }
    const relevantTypeIds = [
      ...Object.values(BASE_CATALOG_CODES),
      ...DOCUMENT_SOURCE_TYPE_CODES,
    ]
      .map((code) => typeByCode.get(code)?.id)
      .filter((id): id is string => !!id);
    const axleConfigurations =
      await this.axleConfigurationsService.findActive(organizationId);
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

    const activeFor = (code: string): Parameter[] => {
      const type = typeByCode.get(code);
      if (!type) return [];
      return (parametersByTypeId.get(type.id) ?? [])
        .filter((p) => p.active)
        .map((p) => this.resolveFileAttributes(p, type));
    };

    const documents = deriveDocumentCatalogs<Parameter>({
      clientDocument: activeFor(DOCUMENT_CATALOG_CODES.clientDocument),
      deliverableDocument: activeFor(
        DOCUMENT_CATALOG_CODES.deliverableDocument,
      ),
      legacy: {
        requiredQuoteDocument: activeFor(
          LEGACY_DOCUMENT_TYPE_CODES.requiredQuoteDocument,
        ),
        formTemplate: activeFor(LEGACY_DOCUMENT_TYPE_CODES.formTemplate),
        dataPolicy: activeFor(LEGACY_DOCUMENT_TYPE_CODES.dataPolicy),
        approvalDocument: activeFor(
          LEGACY_DOCUMENT_TYPE_CODES.approvalDocument,
        ),
        signableDocument: activeFor(
          LEGACY_DOCUMENT_TYPE_CODES.signableDocument,
        ),
      },
    });

    return {
      documentType: activeFor(BASE_CATALOG_CODES.documentType),
      measurementUnit: activeFor(BASE_CATALOG_CODES.measurementUnit),
      vehicleType: activeFor(BASE_CATALOG_CODES.vehicleType),
      axleConfiguration: axleConfigurations,
      pickupFrequency: activeFor(BASE_CATALOG_CODES.pickupFrequency),
      ...documents,
    };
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
