import { extname } from 'path';
import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { FileStorageService } from '../../../common/storage/file-storage.service';

const MIME_TYPES_BY_EXTENSION: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.doc': 'application/msword',
  '.docx':
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xls': 'application/vnd.ms-excel',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};
import {
  PARAMETER_REPOSITORY,
  type ParameterRepositoryPort,
} from '../domain/ports/parameter.repository.port';
import {
  PARAMETER_TYPE_REPOSITORY,
  type ParameterTypeRepositoryPort,
} from '../domain/ports/parameter-type.repository.port';

@Injectable()
export class PublicParameterFilesService {
  constructor(
    @Inject(PARAMETER_REPOSITORY)
    private readonly parameterRepository: ParameterRepositoryPort,
    @Inject(PARAMETER_TYPE_REPOSITORY)
    private readonly parameterTypeRepository: ParameterTypeRepositoryPort,
    private readonly fileStorage: FileStorageService,
  ) {}

  async resolveDownload(parameterId: string) {
    const parameter = await this.parameterRepository.findById(parameterId);
    if (!parameter) {
      throw new NotFoundException('Parameter not found');
    }

    const parameterType = await this.parameterTypeRepository.findById(
      parameter.parameterTypeId,
    );
    const attributeDefinition = parameterType?.attributeDefinitions.find(
      (attr) => attr.name === 'url' && attr.type === 'FILE',
    );
    if (!attributeDefinition) {
      throw new NotFoundException('Parameter not found');
    }

    const storagePath = parameter.attributes.url;
    if (typeof storagePath !== 'string' || !storagePath) {
      throw new NotFoundException('Parameter not found');
    }

    const extension = extname(storagePath);
    return {
      absolutePath: this.fileStorage.resolvePath(storagePath),
      filename: `${parameter.name}${extension}`,
      mimeType:
        MIME_TYPES_BY_EXTENSION[extension] ?? 'application/octet-stream',
    };
  }
}
