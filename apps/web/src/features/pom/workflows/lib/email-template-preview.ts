import {
    renderWorkflowHtml,
    renderWorkflowText,
    type WorkflowEffect,
    type WorkflowEmailVariable,
} from '@repo/shared';

export const WORKFLOW_EMAIL_SAMPLE: Record<WorkflowEmailVariable, string> = {
    folio: 'SOL-0042',
    cliente: 'Acme S.A.S.',
    etapa: '',
    etapa_anterior: '',
    accion: '',
    motivo: 'El cliente pidió cambiar la fecha',
    responsable: 'Ana Pérez',
    empresa: 'Tu empresa',
};

function escapeHtml(value: string): string {
    return value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

export function buildWorkflowEmailPreview(
    effect: Pick<WorkflowEffect, 'subject' | 'body' | 'bodyHtml' | 'htmlEnabled'>,
    sample: Record<WorkflowEmailVariable, string>,
): string {
    if (effect.htmlEnabled && effect.bodyHtml?.trim()) {
        return renderWorkflowHtml(effect.bodyHtml, sample);
    }
    const subject = escapeHtml(
        renderWorkflowText(effect.subject, sample).replace(/\s+/g, ' ').trim(),
    );
    const paragraphs = renderWorkflowText(effect.body, sample)
        .split(/\n{2,}/)
        .map((block) => block.trim())
        .filter(Boolean)
        .map(
            (block) =>
                `<p style="margin:0 0 16px">${block
                    .split('\n')
                    .map(escapeHtml)
                    .join('<br>')}</p>`,
        )
        .join('');
    return `<!doctype html>
<html lang="es">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${subject}</title></head>
<body style="margin:0;padding:0;background-color:#fafafa;font-family:ui-sans-serif,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#fafafa;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:600px;max-width:100%;">
          <tr>
            <td style="background:linear-gradient(135deg,#055114 0%,#0e8c2a 100%);border-radius:14px 14px 0 0;padding:28px 32px;text-align:center;">
              <span style="font-size:18px;font-weight:700;color:#ffffff;">Operations360</span>
            </td>
          </tr>
          <tr>
            <td style="background-color:#ffffff;border:1px solid #e4e4e7;border-top:0;padding:32px;">
              <h1 style="margin:0 0 16px;font-size:20px;line-height:1.3;font-weight:600;color:#18181b;">${subject}</h1>
              <div style="font-size:14px;line-height:1.6;color:#18181b;">${paragraphs}</div>
            </td>
          </tr>
          <tr>
            <td style="background-color:#ffffff;border:1px solid #e4e4e7;border-top:1px solid #e4e4e7;border-radius:0 0 14px 14px;padding:20px 32px;text-align:center;">
              <p style="margin:0;font-size:12px;line-height:1.5;color:#71717a;">Este es un correo automático.</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}
