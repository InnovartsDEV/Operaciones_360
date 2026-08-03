export type User = {
    id: string;
    email: string;
    emailVerified: boolean;
    name: string;
    image: string | null;

    username: string | null;
    displayUsername: string | null;

    role: string | null;
    banned: boolean | null;
    banReason: string | null;
    banExpires: Date | null;

    twoFactorEnabled: boolean;
    status: boolean;
}
