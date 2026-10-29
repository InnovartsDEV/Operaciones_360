import { ApiError } from './api-client';

const MAX_TRANSIENT_RETRIES = 3;

export function retryTransientErrors(failureCount: number, error: unknown): boolean {
    if (failureCount >= MAX_TRANSIENT_RETRIES) return false;
    if (!(error instanceof ApiError)) return true;
    return error.offline || error.statusCode >= 500;
}
