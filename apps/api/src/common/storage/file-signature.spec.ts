import { mkdtemp, rm, writeFile } from 'fs/promises';
import { tmpdir } from 'os';
import { join } from 'path';
import { BadRequestException } from '@nestjs/common';
import {
  assertFileContentMatchesMimeType,
  fileContentMatchesMimeType,
} from './file-signature';

const DOCX =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

describe('file-signature', () => {
  let dir: string;

  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), 'file-signature-'));
  });

  afterAll(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  async function fixture(name: string, content: Buffer | string) {
    const path = join(dir, name);
    await writeFile(path, content);
    return path;
  }

  it.each([
    ['doc.pdf', Buffer.from('%PDF-1.7\n'), 'application/pdf'],
    [
      'bom.pdf',
      Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from('%PDF-1.4')]),
      'application/pdf',
    ],
    ['img.jpg', Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00]), 'image/jpeg'],
    [
      'img.png',
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]),
      'image/png',
    ],
    [
      'old.xls',
      Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]),
      'application/vnd.ms-excel',
    ],
    ['new.docx', Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14]), DOCX],
  ])('accepts %s as %s', async (name, content, mimeType) => {
    const path = await fixture(name, content);
    await expect(fileContentMatchesMimeType(path, mimeType)).resolves.toBe(
      true,
    );
  });

  it.each([
    ['fake.pdf', 'no soy un pdf', 'application/pdf'],
    ['fake.png', 'texto plano', 'image/png'],
    ['pdf-as.png', '%PDF-1.7', 'image/png'],
    ['empty.pdf', '', 'application/pdf'],
    ['any.exe', 'MZ', 'application/x-msdownload'],
  ])('rejects %s declared as %s', async (name, content, mimeType) => {
    const path = await fixture(name, content);
    await expect(fileContentMatchesMimeType(path, mimeType)).resolves.toBe(
      false,
    );
  });

  it('throws BadRequestException when the content does not match', async () => {
    const path = await fixture('mismatch.pdf', 'plain text');
    await expect(
      assertFileContentMatchesMimeType({
        path,
        mimetype: 'application/pdf',
      } as Express.Multer.File),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
