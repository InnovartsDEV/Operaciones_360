import { mkdtempSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { NotFoundException, StreamableFile } from '@nestjs/common';
import type { Response } from 'express';
import { FILE_NOT_AVAILABLE_MESSAGE, streamFile } from './stream-file';

type ErrorHandler = (error: Error, response: Response) => void;

describe('streamFile', () => {
  let dir: string;

  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), 'stream-file-'));
  });

  afterAll(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it('streams a file that exists', async () => {
    const path = join(dir, 'foto.png');
    writeFileSync(path, 'contenido');
    const file = await streamFile(path);
    expect(file).toBeInstanceOf(StreamableFile);
    file.getStream().destroy();
  });

  it('answers 404 without the server path when the file is missing', async () => {
    const path = join(dir, 'no-existe.png');
    const error = await streamFile(path).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(NotFoundException);
    const message = (error as NotFoundException).message;
    expect(message).toBe(FILE_NOT_AVAILABLE_MESSAGE);
    expect(message).not.toContain(dir);
  });

  it('does not send the server path when reading fails midway', async () => {
    const path = join(dir, 'otra.png');
    writeFileSync(path, 'contenido');
    const file = await streamFile(path);
    file.getStream().destroy();
    const handler = (file as unknown as { errorHandler: ErrorHandler })
      .errorHandler;
    const end = jest.fn();
    const response = {
      destroyed: false,
      headersSent: false,
      statusCode: 200,
      end,
      destroy: jest.fn(),
    } as unknown as Response;
    handler(new Error(`EIO: fallo leyendo ${path}`), response);
    expect(response.statusCode).toBe(500);
    expect(end).toHaveBeenCalledWith(FILE_NOT_AVAILABLE_MESSAGE);
  });
});
