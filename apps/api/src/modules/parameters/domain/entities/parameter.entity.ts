export interface Parameter {
  id: string;
  parameterTypeId: string;
  organizationId: string;
  code: string;
  name: string;
  description: string | null;
  active: boolean;
  attributes: Record<string, unknown>;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}
