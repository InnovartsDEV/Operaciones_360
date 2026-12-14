import {
  ORDER_WORKFLOW_CATALOG,
  ORDER_WORKFLOW_CURRENT_TEMPLATE,
  validateWorkflow,
  type WorkflowDefinition,
  type WorkflowEffect,
} from '@repo/shared';
import {
  effectRecipients,
  effectVariables,
  memberRoles,
  renderEffectMail,
} from './workflow-effect-mail';

const template = ORDER_WORKFLOW_CURRENT_TEMPLATE.definition;

const mail = (to: WorkflowEffect['to']): WorkflowEffect => ({
  kind: 'send-email',
  to,
  subject: 'Solicitud {folio}',
  body: 'Pasó a {etapa}',
});

const withEffect = (
  pick: (t: WorkflowDefinition['transitions'][number]) => boolean,
  effect: WorkflowEffect,
): WorkflowDefinition => ({
  ...template,
  transitions: template.transitions.map((t) =>
    pick(t) ? { ...t, effects: [effect] } : t,
  ),
});

describe('correos de las salidas', () => {
  it('junta cliente, responsable, roles y correos fijos sin repetir', () => {
    const recipients = effectRecipients(
      {
        client: true,
        assignee: true,
        roles: ['comercial'],
        emails: ['Gerencia@x.co', 'no-es-correo'],
      },
      {
        clientEmail: 'cliente@x.co',
        assigneeEmail: 'ana@x.co',
        membersByRole: [
          { email: 'ana@x.co', roles: ['comercial'] },
          { email: 'luis@x.co', roles: ['admin', 'comercial'] },
          { email: 'eva@x.co', roles: ['admin'] },
        ],
      },
    );
    expect(recipients).toEqual([
      'cliente@x.co',
      'ana@x.co',
      'luis@x.co',
      'Gerencia@x.co',
    ]);
  });

  it('sin cliente con correo ni responsable no inventa destinatarios', () => {
    expect(
      effectRecipients(
        { client: true, assignee: true },
        { clientEmail: null, assigneeEmail: null, membersByRole: [] },
      ),
    ).toEqual([]);
  });

  it('lee los roles separados por coma de better-auth', () => {
    expect(memberRoles('admin, comercial')).toEqual(['admin', 'comercial']);
  });

  it('reemplaza las variables con los nombres de la versión', () => {
    const variables = effectVariables(template, {
      folio: 'SOL-1',
      clientName: 'Acme',
      organizationName: 'BIOGER',
      assigneeName: 'Ana',
      from: 'PROGRAMADA',
      to: 'PENDIENTE_COTIZACION',
      action: 'BACK_TO_QUOTE',
      reason: 'Cambió la cantidad',
    });
    const rendered = renderEffectMail(
      {
        subject: '{folio} · {etapa}',
        body: '{cliente}: de {etapa_anterior} a {etapa} ({accion}). {motivo} {desconocida}',
      },
      variables,
    );
    expect(rendered.subject).toBe('SOL-1 · Pendiente de cotizar');
    expect(rendered.body).toBe(
      'Acme: de Programada a Pendiente de cotizar (Volver a cotización). Cambió la cantidad {desconocida}',
    );
  });

  it('el validador acepta un correo en una salida manual propia', () => {
    const definition = withEffect(
      (t) => t.from === 'PROGRAMADA' && t.action === 'BACK_TO_QUOTE',
      mail({ client: true }),
    );
    expect(
      validateWorkflow(definition, ORDER_WORKFLOW_CATALOG).filter((issue) =>
        issue.code.startsWith('effect'),
      ),
    ).toEqual([]);
  });

  it('el validador no deja correos en acciones con pantalla propia ni sin destinatarios', () => {
    const dedicated = withEffect(
      (t) => t.action === 'QUOTE_SEND',
      mail({ client: true }),
    );
    expect(
      validateWorkflow(dedicated, ORDER_WORKFLOW_CATALOG).map((i) => i.code),
    ).toContain('effect-not-allowed');
    const nobody = withEffect(
      (t) => t.from === 'PROGRAMADA' && t.action === 'BACK_TO_QUOTE',
      mail({}),
    );
    expect(
      validateWorkflow(nobody, ORDER_WORKFLOW_CATALOG).map((i) => i.code),
    ).toContain('effect-no-recipients');
  });
});
