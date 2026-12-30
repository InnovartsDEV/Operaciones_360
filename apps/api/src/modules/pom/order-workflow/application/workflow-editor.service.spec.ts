import { ForbiddenException } from '@nestjs/common';
import {
  ORDER_WORKFLOW_CURRENT_TEMPLATE,
  type WorkflowDefinition,
} from '@repo/shared';
import { WorkflowEditor, missingCodeActions } from './workflow-editor.service';

jest.mock('../../../../lib/role-permissions', () => ({
  getEffectiveRoles: jest.fn(),
}));

const template: WorkflowDefinition = ORDER_WORKFLOW_CURRENT_TEMPLATE.definition;

describe('missingCodeActions', () => {
  it('no pide nada si no hay versión publicada', () => {
    expect(missingCodeActions(null, template)).toEqual([]);
  });

  it('no pide nada si el borrador conserva las acciones del sistema', () => {
    expect(missingCodeActions(template, template)).toEqual([]);
  });

  it('avisa las acciones del sistema o del cliente que el borrador quitó', () => {
    const draft: WorkflowDefinition = {
      ...template,
      transitions: template.transitions.filter(
        (transition) =>
          transition.action !== 'QUOTE_SEND' &&
          transition.action !== 'START_EXECUTION',
      ),
    };
    expect(missingCodeActions(template, draft).sort()).toEqual([
      'QUOTE_SEND',
      'START_EXECUTION',
    ]);
  });

  it('deja quitar acciones manuales comunes', () => {
    const draft: WorkflowDefinition = {
      ...template,
      transitions: template.transitions.filter(
        (transition) => transition.action !== 'BLOCK',
      ),
    };
    expect(missingCodeActions(template, draft)).toEqual([]);
  });

  it('no exige acciones de cotización si el módulo QUOTES está apagado', () => {
    const draft: WorkflowDefinition = {
      ...template,
      transitions: template.transitions.filter(
        (transition) =>
          !['QUOTE_SEND', 'CLIENT_ACCEPT', 'CLIENT_REJECT'].includes(
            transition.action,
          ),
      ),
    };
    expect(
      missingCodeActions(template, draft, {
        modules: new Set(['ORDERS']),
        siesaEnabled: false,
      }),
    ).toEqual([]);
  });

  it('no exige aprobar mora si CREDIT_CHECK está apagado', () => {
    const draft: WorkflowDefinition = {
      ...template,
      transitions: template.transitions.filter(
        (transition) => transition.action !== 'CREDIT_APPROVE',
      ),
    };
    expect(
      missingCodeActions(template, draft, {
        modules: new Set(['ORDERS']),
        siesaEnabled: false,
      }),
    ).toEqual([]);
  });

  it('no exige ERP_CLIENT_CREATED sin integración Siesa', () => {
    const draft: WorkflowDefinition = {
      ...template,
      transitions: template.transitions.filter(
        (transition) => transition.action !== 'ERP_CLIENT_CREATED',
      ),
    };
    expect(
      missingCodeActions(template, draft, {
        modules: new Set(['ORDERS', 'QUOTES', 'CREDIT_CHECK']),
        siesaEnabled: false,
      }),
    ).toEqual([]);
    expect(
      missingCodeActions(template, draft, {
        modules: new Set(['ORDERS', 'QUOTES', 'CREDIT_CHECK']),
        siesaEnabled: true,
      }),
    ).toEqual(['ERP_CLIENT_CREATED']);
  });

  it('no exige START_EXECUTION si el borrador no tiene etapas de programación o ejecución', () => {
    const draft: WorkflowDefinition = {
      ...template,
      states: template.states.filter(
        (state) =>
          state.category !== 'SCHEDULED' && state.category !== 'IN_PROGRESS',
      ),
      transitions: template.transitions.filter(
        (transition) => transition.action !== 'START_EXECUTION',
      ),
    };
    expect(
      missingCodeActions(template, draft, {
        modules: new Set(['ORDERS']),
        siesaEnabled: false,
      }),
    ).toEqual([]);
  });
});

describe('WorkflowEditor.assertCan', () => {
  const build = (granted: boolean) => {
    const transitions = {
      hasPermission: jest.fn().mockResolvedValue(granted),
    };
    return {
      editor: new WorkflowEditor(
        {} as never,
        {} as never,
        transitions as never,
      ),
      transitions,
    };
  };

  it('el superadmin edita y publica sin permiso de la empresa', async () => {
    const { editor, transitions } = build(false);
    await expect(
      editor.assertCan(
        'org-1',
        { userId: 'u', globalRole: 'superadmin' },
        'publish',
      ),
    ).resolves.toBeUndefined();
    expect(transitions.hasPermission).not.toHaveBeenCalled();
  });

  it('un miembro con el permiso puede', async () => {
    const { editor, transitions } = build(true);
    await expect(
      editor.assertCan('org-1', { userId: 'u', globalRole: null }, 'update'),
    ).resolves.toBeUndefined();
    expect(transitions.hasPermission).toHaveBeenCalledWith(
      'org-1',
      'u',
      'workflow:update',
    );
  });

  it('un miembro sin el permiso recibe 403', async () => {
    const { editor } = build(false);
    await expect(
      editor.assertCan('org-1', { userId: 'u', globalRole: null }, 'publish'),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('el catálogo trae acciones, comprobaciones, permisos y la plantilla', () => {
    const { editor } = build(false);
    const catalog = editor.catalog();
    expect(catalog.actions.some((action) => action.code === 'QUOTE_SEND')).toBe(
      true,
    );
    expect(
      catalog.checks.some((check) => check.key === 'contrato-firmado'),
    ).toBe(true);
    expect(catalog.permissions).toContain('workflow:publish');
    expect(catalog.templates.map((t) => t.code)).toEqual(['SOLICITUDES']);
  });
});
