import type {
  CreateDriverCrewMember,
  UpdateDriverCrewMember,
} from '@repo/shared';
import type { DriverCrewMember } from '../entities/driver-crew-member.entity';

export const DRIVER_CREW_MEMBER_REPOSITORY = Symbol(
  'DRIVER_CREW_MEMBER_REPOSITORY',
);

export interface DriverCrewMemberRepositoryPort {
  create(
    organizationId: string,
    dto: CreateDriverCrewMember,
  ): Promise<DriverCrewMember>;
  findAll(organizationId: string): Promise<DriverCrewMember[]>;
  findById(id: string): Promise<DriverCrewMember | null>;
  findByDocument(
    organizationId: string,
    documentNumber: string,
  ): Promise<DriverCrewMember | null>;
  update(id: string, dto: UpdateDriverCrewMember): Promise<DriverCrewMember>;
  remove(id: string): Promise<void>;
}
