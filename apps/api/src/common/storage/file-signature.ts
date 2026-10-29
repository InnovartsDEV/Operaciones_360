import { open } from 'fs/promises';
import { BadRequestException } from '@nestjs/common';

const HEADER_BYTES = 1024;

const PDF = Buffer.from('%PDF-', 'latin1');
const JPEG = Buffer.from([0xff, 0xd8, 0xff]);
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const OLE2 = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
const ZIP = Buffer.from([0x50, 0x4b, 0x03, 0x04]);

const startsWith = (signature: Buffer) => (header: Buffer) =>
  header.subarray(0, signature.length).equals(signature);

const MATCHERS: Record<string, (header: Buffer) => boolean> = {
  'application/pdf': (header) => header.indexOf(PDF) !== -1,
  'image/jpeg': startsWith(JPEG),
  'image/png': startsWith(PNG),
  'application/msword': startsWith(OLE2),
  'application/vnd.ms-excel': startsWith(OLE2),
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
    startsWith(ZIP),
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':
    startsWith(ZIP),
};

async function readHeader(path: string): Promise<Buffer> {
  const handle = await open(path, 'r');
  try {
    const buffer = Buffer.alloc(HEADER_BYTES);
    const { bytesRead } = await handle.read(buffer, 0, HEADER_BYTES, 0);
    return buffer.subarray(0, bytesRead);
  } finally {
    await handle.close();
  }
}

export async function fileContentMatchesMimeType(
  path: string,
  mimeType: string,
): Promise<boolean> {
  const matcher = MATCHERS[mimeType];
  if (!matcher) return false;
  return matcher(await readHeader(path));
}

export async function assertFileContentMatchesMimeType(
  file: Express.Multer.File,
): Promise<void> {
  if (!(await fileContentMatchesMimeType(file.path, file.mimetype))) {
    throw new BadRequestException(
      'El contenido del archivo no corresponde a su formato. Verifica que no esté dañado o renombrado.',
    );
  }
}
