import { isWasteRequestInProgress, type WasteRequest } from '@repo/shared';

export function shouldShowWasteRequestProgress(wasteRequest: WasteRequest): boolean {
    if (!wasteRequest.progress) return false;
    return isWasteRequestInProgress(wasteRequest.status) || wasteRequest.progress.deliveredKg > 0;
}
