export const ROLE_OVERRIDE_REPOSITORY = Symbol('ROLE_OVERRIDE_REPOSITORY');

export interface RoleOverrideRepositoryPort {
  upsert(
    organizationId: string,
    role: string,
    permission: Record<string, string[]>,
  ): Promise<void>;
}
