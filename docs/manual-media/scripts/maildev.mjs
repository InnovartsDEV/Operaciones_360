export const MAILDEV = process.env.MAILDEV_URL ?? 'http://localhost:1080';

export async function clearMail() {
  await fetch(`${MAILDEV}/api/email/all`, { method: 'DELETE' }).catch(() => {});
}

export async function waitMail(to, { timeout = 60000 } = {}) {
  const until = Date.now() + timeout;
  while (Date.now() < until) {
    const list = await fetch(`${MAILDEV}/api/email`).then((r) => r.json(), () => []);
    const hit = list.filter((m) => m.to?.some((t) => t.address?.toLowerCase() === to.toLowerCase())).at(-1);
    if (hit) return hit;
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error(`No llegó correo a ${to}`);
}

export async function showMail(page, mail) {
  await page.setContent(`<!doctype html><meta charset="utf-8">${mail.html}`, { waitUntil: 'load' });
}

export function firstLink(mail, pattern) {
  const hrefs = [...String(mail.html ?? '').matchAll(/href="([^"]+)"/g)].map((m) => m[1].replace(/&amp;/g, '&'));
  const hit = hrefs.find((h) => pattern.test(h));
  if (!hit) throw new Error(`Sin enlace ${pattern} en ${mail.subject}: ${hrefs.join(' ')}`);
  return hit;
}
