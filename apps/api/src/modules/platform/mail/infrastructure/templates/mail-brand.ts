import { AsyncLocalStorage } from 'node:async_hooks';

export const PLATFORM_BRAND_NAME = 'Operations360';

export type MailBrandLogo =
  | { kind: 'inline'; content: Buffer; contentType: string; extension: string }
  | { kind: 'url'; url: string };

export type MailBrand = {
  name: string;
  logo: MailBrandLogo | null;
};

const storage = new AsyncLocalStorage<MailBrand>();

export function runWithMailBrand<T>(brand: MailBrand | null, fn: () => T): T {
  return brand ? storage.run(brand, fn) : fn();
}

export function currentMailBrand(): MailBrand | undefined {
  return storage.getStore();
}

export function currentBrandName(): string {
  return currentMailBrand()?.name ?? PLATFORM_BRAND_NAME;
}

const INLINE_IMAGE_TYPES: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
};

export function parseBrandLogo(
  value: string | null | undefined,
): MailBrandLogo | null {
  const logo = value?.trim();
  if (!logo) return null;
  if (/^https:\/\//i.test(logo)) return { kind: 'url', url: logo };
  const match = /^data:([^;,]+);base64,([A-Za-z0-9+/=\s]+)$/i.exec(logo);
  if (!match) return null;
  const contentType = match[1].toLowerCase();
  const extension = INLINE_IMAGE_TYPES[contentType];
  if (!extension) return null;
  const content = Buffer.from(match[2], 'base64');
  if (content.length === 0) return null;
  return { kind: 'inline', content, contentType, extension };
}

export function formatFrom(address: string, brandName: string): string {
  const bare = /<([^>]+)>/.exec(address)?.[1] ?? address.trim();
  const name = brandName.replace(/["\\\r\n]/g, '').trim();
  return name ? `"${name}" <${bare}>` : bare;
}
