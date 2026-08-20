import type { User } from './user';

export type Member = {
    id: string;
    organizationId: string;
    userId: string;
    role: string;
    areaId: string | null;
    createdAt: Date;
    user: Pick<User, 'id' | 'name' | 'email' | 'image' | 'username'>;
};
