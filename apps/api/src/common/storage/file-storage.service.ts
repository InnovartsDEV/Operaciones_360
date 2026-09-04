import { randomUUID } from 'crypto';
import { existsSync, mkdirSync } from 'fs';
import { extname, join, resolve } from 'path';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { diskStorage, type StorageEngine } from 'multer';

export const ALLOWED_DOCUMENT_MIME_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
];
export const ALLOWED_FORMAT_MIME_TYPES = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
];
export const ALLOWED_QUOTE_DOCUMENT_MIME_TYPES = Array.from(
  new Set([...ALLOWED_DOCUMENT_MIME_TYPES, ...ALLOWED_FORMAT_MIME_TYPES]),
);
export const MAX_DOCUMENT_SIZE_BYTES = 10 * 1024 * 1024;

@Injectable()
export class FileStorageService {
  readonly uploadsDir: string;

  constructor(private readonly config: ConfigService) {
    const configured = this.config.get<string>('UPLOADS_DIR');
    this.uploadsDir = configured
      ? resolve(configured)
      : join(process.cwd(), 'uploads');
    if (!existsSync(this.uploadsDir)) {
      mkdirSync(this.uploadsDir, { recursive: true });
    }
  }

  storage(): StorageEngine {
    return diskStorage({
      destination: this.uploadsDir,
      filename: (_req, file, callback) => {
        callback(null, `${randomUUID()}${extname(file.originalname)}`);
      },
    });
  }

  resolvePath(storagePath: string): string {
    return join(this.uploadsDir, storagePath);
  }
}
