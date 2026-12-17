import { currentBrandName } from './mail-brand';

export type EmailAccent = 'green' | 'amber' | 'red';

export type EmailCta = { label: string; url: string };

const ACCENT_COLORS: Record<
  EmailAccent,
  { from: string; to: string; text: string }
> = {
  green: { from: '#055114', to: '#0e8c2a', text: '#ffffff' },
  amber: { from: '#f59e0b', to: '#fbbf24', text: '#18181b' },
  red: { from: '#dc2626', to: '#ef4444', text: '#ffffff' },
};

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderButton(cta: EmailCta, accent: EmailAccent): string {
  const { from, text } = ACCENT_COLORS[accent];
  return `
    <table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:24px;">
      <tr>
        <td style="border-radius:10px;background-color:${from};">
          <a href="${escapeHtml(cta.url)}" style="display:inline-block;padding:10px 20px;font-size:14px;font-weight:600;color:${text};text-decoration:none;border-radius:10px;">${escapeHtml(cta.label)}</a>
        </td>
      </tr>
    </table>
    <p style="margin:12px 0 0;font-size:12px;line-height:1.5;color:#71717a;">Si el botón no funciona, copia y pega este enlace en tu navegador:<br><a href="${escapeHtml(cta.url)}" style="color:${from};word-break:break-all;">${escapeHtml(cta.url)}</a></p>
  `;
}

export function renderEmailLayout(opts: {
  title: string;
  bodyHtml: string;
  cta?: EmailCta;
  accent?: EmailAccent;
  logoUrl: string;
}): string {
  const accent = opts.accent ?? 'green';
  const { from, to } = ACCENT_COLORS[accent];
  const ctaHtml = opts.cta ? renderButton(opts.cta, accent) : '';
  const brandName = escapeHtml(currentBrandName());
  const header = opts.logoUrl
    ? `<img src="${escapeHtml(opts.logoUrl)}" alt="${brandName}" width="160" style="display:inline-block;background-color:#ffffff;border-radius:12px;padding:12px 16px 0;max-width:160px;height:auto;border:0;">`
    : `<span style="display:inline-block;font-size:22px;line-height:1.3;font-weight:700;color:#ffffff;">${brandName}</span>`;

  return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(opts.title)}</title>
</head>
<body style="margin:0;padding:0;background-color:#fafafa;font-family:ui-sans-serif,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#fafafa;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:600px;max-width:100%;">
          <tr>
            <td style="background:linear-gradient(135deg,${from} 0%,${to} 100%);border-radius:14px 14px 0 0;padding:28px 32px;text-align:center;">
              ${header}
            </td>
          </tr>
          <tr>
            <td style="background-color:#ffffff;border:1px solid #e4e4e7;border-top:0;padding:32px;">
              <h1 style="margin:0 0 16px;font-family:inherit;font-size:20px;line-height:1.3;font-weight:600;color:#18181b;">${escapeHtml(opts.title)}</h1>
              <div style="font-size:14px;line-height:1.6;color:#18181b;">${opts.bodyHtml}</div>
              ${ctaHtml}
            </td>
          </tr>
          <tr>
            <td style="background-color:#ffffff;border:1px solid #e4e4e7;border-top:1px solid #e4e4e7;border-radius:0 0 14px 14px;padding:20px 32px;text-align:center;">
              <p style="margin:0;font-size:12px;line-height:1.5;color:#71717a;">© 2026 ${brandName} · Este es un correo automático, no respondas a esta dirección.</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function renderEmailText(opts: {
  title: string;
  lines: string[];
  cta?: EmailCta;
}): string {
  const parts = [opts.title, '', ...opts.lines];
  if (opts.cta) {
    parts.push('', `${opts.cta.label}: ${opts.cta.url}`);
  }
  parts.push('', `© 2026 ${currentBrandName()}`);
  return parts.join('\n');
}
