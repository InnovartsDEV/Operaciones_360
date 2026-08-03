export type SystemSettings = {
    id: string;
    maxLoginAttempts: number;
    lockoutWindowMinutes: number;
    sessionExpirationMinutes: number;
    passwordMinLength: number;
    createdAt: string;
    updatedAt: string;
};
