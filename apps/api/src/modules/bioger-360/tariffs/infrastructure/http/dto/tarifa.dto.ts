import { createZodDto } from 'nestjs-zod';
import {
  assignClienteTarifaResiduoSchema,
  assignClienteTarifaVehiculoSchema,
  createTarifaResiduoSchema,
  createTarifaVehiculoSchema,
  selectableTarifasResiduoQuerySchema,
  selectableTarifasVehiculoQuerySchema,
  setTarifaStatusSchema,
  updateTarifaResiduoSchema,
  updateTarifaVehiculoSchema,
} from '@repo/shared';

export class CreateTarifaResiduoDto extends createZodDto(
  createTarifaResiduoSchema,
) {}
export class UpdateTarifaResiduoDto extends createZodDto(
  updateTarifaResiduoSchema,
) {}
export class CreateTarifaVehiculoDto extends createZodDto(
  createTarifaVehiculoSchema,
) {}
export class UpdateTarifaVehiculoDto extends createZodDto(
  updateTarifaVehiculoSchema,
) {}
export class SetTarifaStatusDto extends createZodDto(setTarifaStatusSchema) {}
export class AssignClienteTarifaResiduoDto extends createZodDto(
  assignClienteTarifaResiduoSchema,
) {}
export class AssignClienteTarifaVehiculoDto extends createZodDto(
  assignClienteTarifaVehiculoSchema,
) {}
export class SelectableTarifasResiduoQueryDto extends createZodDto(
  selectableTarifasResiduoQuerySchema,
) {}
export class SelectableTarifasVehiculoQueryDto extends createZodDto(
  selectableTarifasVehiculoQuerySchema,
) {}
