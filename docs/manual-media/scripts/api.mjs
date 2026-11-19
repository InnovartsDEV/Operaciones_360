import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const root = path.resolve(here, '..');
export const repo = path.resolve(root, '..', '..');
export const accounts = JSON.parse(fs.readFileSync(path.join(root, 'demo-accounts.json'), 'utf8'));

export function superadminCredentials() {
  const seed = fs.readFileSync(path.join(repo, 'apps/api/prisma/seed.ts'), 'utf8');
  return {
    email: seed.match(/SUPERADMIN_EMAIL = '([^']+)'/)[1],
    password: seed.match(/SUPERADMIN_PASSWORD = '([^']+)'/)[1],
  };
}

export function session() {
  let cookie = '';
  async function send(method, url, body) {
    for (let attempt = 0; ; attempt++) {
      try {
        return await fetch(accounts.api + url, {
          method,
          headers: { 'content-type': 'application/json', cookie, origin: accounts.web },
          body: body === undefined ? undefined : JSON.stringify(body),
        });
      } catch (e) {
        if (attempt >= 30) throw e;
        await new Promise((r) => setTimeout(r, 2000));
      }
    }
  }
  async function call(method, url, body) {
    const r = await send(method, url, body);
    const set = r.headers.getSetCookie?.() ?? [];
    if (set.length) {
      const jar = new Map(cookie ? cookie.split('; ').map((c) => c.split(/=(.*)/s).slice(0, 2)) : []);
      for (const c of set) {
        const [k, v] = c.split(';')[0].split(/=(.*)/s);
        jar.set(k, v);
      }
      cookie = [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
    }
    const text = await r.text();
    let json;
    try { json = JSON.parse(text); } catch { json = { raw: text.slice(0, 300) }; }
    return { status: r.status, json };
  }
  return {
    call,
    async login(email, password) {
      const r = await call('POST', '/api/auth/sign-in/email', { email, password });
      if (r.status !== 200) throw new Error(`login ${email} -> ${r.status} ${JSON.stringify(r.json).slice(0, 200)}`);
      return r;
    },
    async activate(slug = accounts.orgSlug) {
      return call('POST', '/api/auth/organization/set-active', { organizationSlug: slug });
    },
  };
}
