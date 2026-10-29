import { HttpException } from '@nestjs/common';

export async function atVehiclePosition<T>(
  index: number,
  total: number,
  run: () => Promise<T>,
): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (total > 1 && error instanceof HttpException) {
      throw new HttpException(
        `Vehículo ${index + 1}: ${error.message}`,
        error.getStatus(),
      );
    }
    throw error;
  }
}
