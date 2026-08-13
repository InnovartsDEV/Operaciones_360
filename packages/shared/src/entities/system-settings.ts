export type SystemSettings = {
    id: string;
    maxLoginAttempts: number;
    lockoutWindowMinutes: number;
    sessionExpirationMinutes: number;
    passwordMinLength: number;
    authGradientFrom: string;
    authGradientTo: string;
    particleColor: string;
    createdAt: string;
    updatedAt: string;
};
