export type BrandLogo =
  | { kind: 'inline'; content: Buffer; contentType: string; extension: string }
  | { kind: 'url'; url: string };

const INLINE_IMAGE_TYPES: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
};

export function parseBrandLogo(
  value: string | null | undefined,
): BrandLogo | null {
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

const PDF_IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/jpg']);

export function parsePdfBrandLogo(
  value: string | null | undefined,
): Buffer | null {
  const logo = parseBrandLogo(value);
  if (logo?.kind !== 'inline' || !PDF_IMAGE_TYPES.has(logo.contentType)) {
    return null;
  }
  return logo.content;
}
