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
export const MAX_DOCUMENT_SIZE_BYTES = 10 * 1024 * 1024;

// Files never touch `public/` (main.ts's useStaticAssets) — these carry
// personal data (RUT, cédula, certificaciones) and are only ever served
// through the permission-gated download endpoint.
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

  // `storagePath` is just the generated filename (never the original), so
  // this is the only place that knows how to turn it into a real path.
  resolvePath(storagePath: string): string {
    return join(this.uploadsDir, storagePath);
  }
}
