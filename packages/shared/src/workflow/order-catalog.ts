import { ORGANIZATION_MODULES } from '../lib/organization-modules';
import type { WorkflowCatalog } from './definition';

export const ORDER_WORKFLOW_ACTIONS = {
    SUBMIT: { label: 'Registrar la solicitud', triggers: ['SYSTEM'], dedicated: true },
    REVIEW: { label: 'Revisar', triggers: ['MANUAL'], dedicated: false },
    BLOCK: { label: 'Bloquear', triggers: ['MANUAL'], dedicated: false },
    CREDIT_APPROVE: { label: 'Aprobar mora', triggers: ['MANUAL'], dedicated: true },
    TO_QUOTE: { label: 'Pasar a cotizar', triggers: ['MANUAL'], dedicated: false },
    TO_SCHEDULING: { label: 'Pasar a programación', triggers: ['MANUAL'], dedicated: false },
    QUOTE_SEND: { label: 'Enviar cotización', triggers: ['MANUAL'], dedicated: true },
    CLIENT_ACCEPT: { label: 'Aceptar cotización', triggers: ['CLIENT'], dedicated: true },
    CLIENT_REJECT: { label: 'Rechazar cotización', triggers: ['CLIENT'], dedicated: true },
    REQUOTE: { label: 'Volver a cotizar', triggers: ['MANUAL'], dedicated: false },
    ERP_CLIENT_CREATED: { label: 'Revalidar con el ERP', triggers: ['SYSTEM'], dedicated: true },
    START_EXECUTION: { label: 'Iniciar ejecución', triggers: ['SYSTEM'], dedicated: true },
    BACK_TO_QUOTE: { label: 'Devolver a cotización', triggers: ['MANUAL'], dedicated: false },
    CLOSE: { label: 'Cerrar', triggers: ['MANUAL'], dedicated: false },
    REJECT: { label: 'Rechazar', triggers: ['MANUAL'], dedicated: false },
    REOPEN: { label: 'Reabrir', triggers: ['MANUAL'], dedicated: false },
} as const satisfies WorkflowCatalog['actions'];

export type OrderWorkflowAction = keyof typeof ORDER_WORKFLOW_ACTIONS;

export const ORDER_WORKFLOW_CHECKS = {
    'cliente-verificado': { label: 'Cliente verificado' },
    'cartera-al-dia': { label: 'Cartera al día' },
    'cartera-consultable': { label: 'Cartera consultada' },
    'mora-confirmada': { label: 'Mora confirmada' },
    'tarifas-completas': { label: 'Tarifas completas y vigentes' },
    'ejes-definidos': { label: 'Configuración de ejes definida' },
    'correo-portal': { label: 'Cliente con cuenta o correo para el portal' },
    'contrato-firmado': { label: 'Contrato firmado' },
    'con-pendiente-programacion': { label: 'Pendiente de programación' },
    'sin-servicios-activos': { label: 'Sin servicios activos' },
    'sin-servicios-en-curso': { label: 'Sin servicios en curso' },
    'viaje-finalizado': { label: 'Un viaje finalizado' },
} as const satisfies WorkflowCatalog['checks'];

export type OrderWorkflowCheck = keyof typeof ORDER_WORKFLOW_CHECKS;

export const ORDER_WORKFLOW_CATALOG: WorkflowCatalog = {
    actions: ORDER_WORKFLOW_ACTIONS,
    checks: ORDER_WORKFLOW_CHECKS,
    modules: ORGANIZATION_MODULES,
};
