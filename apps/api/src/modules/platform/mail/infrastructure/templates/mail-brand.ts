import { AsyncLocalStorage } from 'node:async_hooks';
import {
  parseBrandLogo,
  type BrandLogo,
} from '../../../../../common/branding/brand-logo';

export { parseBrandLogo };

export const PLATFORM_BRAND_NAME = 'Operations360';

export type MailBrandLogo = BrandLogo;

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

export function formatFrom(address: string, brandName: string): string {
  const bare = /<([^>]+)>/.exec(address)?.[1] ?? address.trim();
  const name = brandName.replace(/["\\\r\n]/g, '').trim();
  return name ? `"${name}" <${bare}>` : bare;
}
