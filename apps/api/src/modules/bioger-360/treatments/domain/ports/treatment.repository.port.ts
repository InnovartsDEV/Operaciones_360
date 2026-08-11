import type { CreateTreatment, UpdateTreatment } from '@repo/shared';
import type {
  TreatmentEntity,
  TreatmentWithWasteTypeIdsEntity,
} from '../entities/treatment.entity';

export const TREATMENT_REPOSITORY = Symbol('TREATMENT_REPOSITORY');

export type TreatmentListQuery = {
  search?: string;
  includeInactive?: boolean;
};

export interface TreatmentRepositoryPort {
  create(
    organizationId: string,
    dto: CreateTreatment,
  ): Promise<TreatmentEntity>;
  findAll(
    organizationId: string,
    query: TreatmentListQuery,
  ): Promise<TreatmentWithWasteTypeIdsEntity[]>;
  findById(id: string): Promise<TreatmentEntity | null>;
  findByCode(
    organizationId: string,
    code: string,
  ): Promise<TreatmentEntity | null>;
  update(id: string, dto: UpdateTreatment): Promise<TreatmentEntity>;
  setActive(id: string, active: boolean): Promise<TreatmentEntity>;
  remove(id: string): Promise<TreatmentEntity>;
  assignWasteType(treatmentId: string, wasteTypeId: string): Promise<void>;
  unassignWasteType(treatmentId: string, wasteTypeId: string): Promise<void>;
  findByWasteType(
    organizationId: string,
    wasteTypeId: string,
  ): Promise<TreatmentEntity[]>;
}
