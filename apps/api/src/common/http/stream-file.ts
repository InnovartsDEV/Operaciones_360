import { constants, createReadStream } from 'fs';
import { access } from 'fs/promises';
import { Logger, NotFoundException, StreamableFile } from '@nestjs/common';
import type { Response } from 'express';

export const FILE_NOT_AVAILABLE_MESSAGE = 'El archivo no está disponible.';

const logger = new Logger('StreamFile');

export async function streamFile(
  absolutePath: string,
): Promise<StreamableFile> {
  try {
    await access(absolutePath, constants.R_OK);
  } catch {
    logger.warn(`Archivo no encontrado: ${absolutePath}`);
    throw new NotFoundException(FILE_NOT_AVAILABLE_MESSAGE);
  }
  return new StreamableFile(createReadStream(absolutePath)).setErrorHandler(
    (error: Error, response: Response) => {
      logger.error(`No se pudo leer ${absolutePath}: ${error.message}`);
      if (response.destroyed) return;
      if (response.headersSent) {
        response.destroy();
        return;
      }
      response.statusCode = 500;
      response.end(FILE_NOT_AVAILABLE_MESSAGE);
    },
  );
}
