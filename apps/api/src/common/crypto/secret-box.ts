import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from 'crypto';

const PREFIX = 'v1';

export class SecretBoxKeyMissingError extends Error {
  constructor() {
    super(
      'Falta la variable INTEGRATIONS_SECRET_KEY: sin ella no se pueden guardar ni leer credenciales de integraciones.',
    );
  }
}

function keyFrom(secret: string | undefined): Buffer {
  if (!secret?.trim()) throw new SecretBoxKeyMissingError();
  return createHash('sha256').update(secret.trim()).digest();
}

export function sealSecret(plain: string, secret: string | undefined): string {
  const key = keyFrom(secret);
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([
    cipher.update(plain, 'utf8'),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return [
    PREFIX,
    iv.toString('base64'),
    tag.toString('base64'),
    encrypted.toString('base64'),
  ].join(':');
}

export function openSecret(sealed: string, secret: string | undefined): string {
  const [prefix, iv, tag, data] = sealed.split(':');
  if (prefix !== PREFIX || !iv || !tag || !data) {
    throw new Error('Credencial guardada con un formato desconocido.');
  }
  const decipher = createDecipheriv(
    'aes-256-gcm',
    keyFrom(secret),
    Buffer.from(iv, 'base64'),
  );
  decipher.setAuthTag(Buffer.from(tag, 'base64'));
  return Buffer.concat([
    decipher.update(Buffer.from(data, 'base64')),
    decipher.final(),
  ]).toString('utf8');
}
