import { unlink } from 'fs/promises';
import { BadRequestException, Injectable } from '@nestjs/common';
import {
  ALLOWED_FORMAT_MIME_TYPES,
  FileStorageService,
} from '../../../../common/storage/file-storage.service';

@Injectable()
export class ParameterAttributeFilesService {
  constructor(private readonly fileStorage: FileStorageService) {}

  async upload(file: Express.Multer.File | undefined) {
    if (!file) {
      throw new BadRequestException('Debe adjuntar un archivo.');
    }

    if (!ALLOWED_FORMAT_MIME_TYPES.includes(file.mimetype)) {
      await unlink(file.path).catch(() => undefined);
      throw new BadRequestException(
        `Formato de archivo no permitido: ${file.mimetype}. Solo se aceptan PDF, Word o Excel.`,
      );
    }

    return { storagePath: file.filename };
  }
}
