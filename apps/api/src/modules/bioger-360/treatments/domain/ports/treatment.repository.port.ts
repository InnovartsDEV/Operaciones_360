import type {
  CreateTreatment,
  TreatmentWasteTypeItem,
  UpdateTreatment,
} from '@repo/shared';
import type {
  TreatmentEntity,
  TreatmentWithDisposalSiteEntity,
  TreatmentWithWasteTypesEntity,
} from '../entities/treatment.entity';

export const TREATMENT_REPOSITORY = Symbol('TREATMENT_REPOSITORY');

export type TreatmentListQuery = {
  search?: string;
  includeInactive?: boolean;
  wasteTypeId?: string;
};

export interface TreatmentRepositoryPort {
  create(
    organizationId: string,
    dto: CreateTreatment,
  ): Promise<TreatmentEntity>;
  findAll(
    organizationId: string,
    query: TreatmentListQuery,
  ): Promise<TreatmentWithWasteTypesEntity[]>;
  findById(id: string): Promise<TreatmentEntity | null>;
  findByIdWithWasteTypes(
    id: string,
  ): Promise<TreatmentWithWasteTypesEntity | null>;
  findByCode(
    organizationId: string,
    code: string,
  ): Promise<TreatmentEntity | null>;
  update(id: string, dto: UpdateTreatment): Promise<TreatmentEntity>;
  setActive(id: string, active: boolean): Promise<TreatmentEntity>;
  remove(id: string): Promise<TreatmentEntity>;
  replaceWasteTypes(
    treatmentId: string,
    items: TreatmentWasteTypeItem[],
  ): Promise<void>;
  findByWasteType(
    organizationId: string,
    wasteTypeId: string,
  ): Promise<TreatmentWithDisposalSiteEntity[]>;
}
