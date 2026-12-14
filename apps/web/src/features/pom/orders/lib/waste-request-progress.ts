import { isOrderInProgress, type WasteRequest } from '@repo/shared';

export function shouldShowWasteRequestProgress(wasteRequest: WasteRequest): boolean {
    if (!wasteRequest.progress) return false;
    return isOrderInProgress(wasteRequest) || wasteRequest.progress.deliveredKg > 0;
}
