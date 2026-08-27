export const NATIVE_EXTERNAL_ID_PREFIX = 'native:';

export function isNativeExternalRequestId(externalRequestId: string): boolean {
  return externalRequestId.startsWith(NATIVE_EXTERNAL_ID_PREFIX);
}
