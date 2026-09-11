import { stripUnsafeChars } from '@repo/shared';

export const MAX_FILE_NAME_LENGTH = 200;

export function safeFileName(filename: string): string {
  return (
    stripUnsafeChars(filename).slice(0, MAX_FILE_NAME_LENGTH) || 'documento'
  );
}

export function contentDisposition(
  type: 'inline' | 'attachment',
  filename: string,
): string {
  const safe = safeFileName(filename);
  return `${type}; filename="${safe}"; filename*=UTF-8''${encodeURIComponent(safe)}`;
}
