import type { AssignMemberArea, Member } from '@repo/shared';

export const MEMBER_REPOSITORY = Symbol('MEMBER_REPOSITORY');

export type UserSearchResult = {
  id: string;
  name: string;
  email: string;
};

export interface MemberRepositoryPort {
  findAll(organizationId: string, role?: string): Promise<Member[]>;
  findById(id: string): Promise<Member | null>;
  updateArea(id: string, dto: AssignMemberArea): Promise<Member>;
  searchUsers(q: string, organizationId: string): Promise<UserSearchResult[]>;
}
