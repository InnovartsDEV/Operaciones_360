import type { WasteRequestStatus } from '../entities/waste-request';
import {
    MODULE_ENABLED_CHECK,
    type WorkflowCondition,
    type WorkflowDefinition,
    type WorkflowState,
    type WorkflowStateCategory,
    type WorkflowTransition,
} from './definition';
import type { OrderWorkflowAction, OrderWorkflowCheck } from './order-catalog';
import type { OrderStageTone } from './order-stage';

const STATE_NAMES: Record<WasteRequestStatus, string> = {
    PENDIENTE: 'Pendiente',
    BLOQUEADA: 'Bloqueada',
    PENDIENTE_COTIZACION: 'Pendiente de cotizar',
    COTIZADA: 'Cotizada',
    PROGRAMADA: 'Programada',
    EN_EJECUCION: 'En ejecución',
    PENDIENTE_CREACION_SIESA: 'Pendiente de creación en Siesa',
    RECHAZADA_CLIENTE: 'Rechazada por el cliente',
    CERRADA: 'Cerrada',
    RECHAZADA: 'Rechazada',
};

const STATE_TONES: Record<WasteRequestStatus, OrderStageTone> = {
    PENDIENTE: 'yellow',
    BLOQUEADA: 'red',
    PENDIENTE_COTIZACION: 'amber',
    COTIZADA: 'sky',
    PROGRAMADA: 'emerald',
    EN_EJECUCION: 'teal',
    PENDIENTE_CREACION_SIESA: 'amber',
    RECHAZADA_CLIENTE: 'yellow',
    CERRADA: 'zinc',
    RECHAZADA: 'rose',
};

const DECIDE_CARTERA = 'wasteRequest:decideCartera';
const VALIDATE_CLIENT = 'wasteRequest:validateClient';
const UPDATE = 'wasteRequest:update';
const REOPEN = 'wasteRequest:reopen';

const quotes: WorkflowCondition = { check: MODULE_ENABLED_CHECK, params: { module: 'QUOTES' } };
const is = (check: OrderWorkflowCheck): WorkflowCondition => ({ check });
const not = (check: OrderWorkflowCheck): WorkflowCondition => ({ check, negate: true });

function state(
    code: WasteRequestStatus,
    category: WorkflowStateCategory,
    extra: Partial<WorkflowState> = {},
): WorkflowState {
    return {
        code,
        name: STATE_NAMES[code],
        category,
        color: STATE_TONES[code],
        ...extra,
    };
}

function auto(code: string, check: OrderWorkflowCheck, label: string) {
    return { code, kind: 'AUTO' as const, check, label };
}

type Step = {
    readonly to: WasteRequestStatus;
    readonly priority?: number;
    readonly when?: readonly WorkflowCondition[];
    readonly requires?: readonly string[];
    readonly permission?: string;
    readonly reason?: boolean;
    readonly loop?: boolean;
    readonly label?: string;
};

const LABELS: Record<OrderWorkflowAction, string> = {
    SUBMIT: 'Registrar',
    REVIEW: 'Revisar',
    BLOCK: 'Bloquear',
    CREDIT_APPROVE: 'Aprobar mora',
    TO_QUOTE: 'Pasar a cotizar',
    TO_SCHEDULING: 'Pasar a programación',
    QUOTE_SEND: 'Enviar al cliente',
    CLIENT_ACCEPT: 'Aceptar',
    CLIENT_REJECT: 'Rechazar',
    REQUOTE: 'Volver a cotizar',
    ERP_CLIENT_CREATED: 'Revalidar',
    START_EXECUTION: 'Iniciar ejecución',
    BACK_TO_QUOTE: 'Devolver a cotización',
    CLOSE: 'Cerrar',
    REJECT: 'Rechazar',
    REOPEN: 'Reabrir',
};

const TRIGGERS: Partial<Record<OrderWorkflowAction, WorkflowTransition['trigger']>> = {
    SUBMIT: 'SYSTEM',
    ERP_CLIENT_CREATED: 'SYSTEM',
    START_EXECUTION: 'SYSTEM',
    CLIENT_ACCEPT: 'CLIENT',
    CLIENT_REJECT: 'CLIENT',
};

function exits(from: WasteRequestStatus | null, action: OrderWorkflowAction, steps: readonly Step[]): WorkflowTransition[] {
    return steps.map((step, index) => ({
        from,
        action,
        to: step.to,
        label: step.label ?? LABELS[action],
        trigger: TRIGGERS[action] ?? 'MANUAL',
        priority: step.priority ?? index + 1,
        permission: step.permission ?? (TRIGGERS[action] === 'SYSTEM' || TRIGGERS[action] === 'CLIENT' ? null : UPDATE),
        requires: step.requires ?? [],
        when: step.when ?? [],
        requiresReason: step.reason ?? false,
        allowsLoop: step.loop ?? false,
    }));
}

const TO_QUOTE_LABEL = 'Pendiente de cotizar';
const TO_SCHEDULING_LABEL = 'Pendiente de programación';

const close = (from: WasteRequestStatus, requires: string[] = []) =>
    exits(from, 'CLOSE', [{ to: 'CERRADA', requires, reason: true, label: 'Cerrada' }]);
const reject = (from: WasteRequestStatus) => exits(from, 'REJECT', [{ to: 'RECHAZADA', reason: true, label: 'Rechazada' }]);

const SERVICES_IDLE = 'SERVICIOS_QUIETOS';

export const ORDER_WORKFLOW_CURRENT_TEMPLATE = {
    code: 'SOLICITUDES',
    version: 1,
    definition: {
        entityType: 'ORDER',
        code: 'SOLICITUDES',
        name: 'Solicitudes',
        states: [
            state('PENDIENTE', 'OPEN', { requirements: [auto('CLIENTE_VERIFICADO', 'cliente-verificado', 'Cliente verificado')] }),
            state('BLOQUEADA', 'BLOCKED', { requirements: [auto('CLIENTE_VERIFICADO', 'cliente-verificado', 'Cliente verificado')] }),
            state('PENDIENTE_COTIZACION', 'QUOTING', {
                requirements: [
                    auto('TARIFAS', 'tarifas-completas', 'Cada ítem y el transporte con tarifa vigente'),
                    auto('EJES', 'ejes-definidos', 'Configuración de ejes si hay transporte'),
                    auto('CORREO_PORTAL', 'correo-portal', 'Cuenta del portal o correo para invitar al cliente'),
                ],
            }),
            state('COTIZADA', 'QUOTED', {
                requirements: [auto('CONTRATO_FIRMADO', 'contrato-firmado', 'El cliente subió el contrato firmado')],
            }),
            state('RECHAZADA_CLIENTE', 'QUOTING'),
            state('PENDIENTE_CREACION_SIESA', 'BLOCKED', {
                requirements: [
                    auto('CLIENTE_EN_SIESA', 'cliente-verificado', 'El cliente ya existe en el ERP'),
                    auto('CARTERA_CONSULTADA', 'cartera-consultable', 'El ERP respondió la consulta de cartera'),
                ],
            }),
            state('PROGRAMADA', 'SCHEDULED', {
                requirements: [
                    auto('PENDIENTE_PROGRAMACION', 'con-pendiente-programacion', 'Pendiente de programación'),
                    auto('SIN_SERVICIOS', 'sin-servicios-activos', 'Ningún servicio sin cancelar'),
                    auto(SERVICES_IDLE, 'sin-servicios-en-curso', 'Ningún servicio en ruta o recolectando'),
                ],
            }),
            state('EN_EJECUCION', 'IN_PROGRESS', {
                requirements: [auto(SERVICES_IDLE, 'sin-servicios-en-curso', 'Ningún servicio en ruta o recolectando')],
            }),
            state('CERRADA', 'COMPLETED', {
                requirements: [auto('SIN_SERVICIOS', 'sin-servicios-activos', 'Ningún servicio sin cancelar')],
            }),
            state('RECHAZADA', 'CANCELLED', { isFinal: true }),
        ],
        transitions: [
            ...exits(null, 'SUBMIT', [
                { to: 'BLOQUEADA', when: [not('cliente-verificado')] },
                { to: 'BLOQUEADA', when: [not('cartera-al-dia')] },
                { to: 'PROGRAMADA' },
            ]),

            ...exits('PENDIENTE', 'REVIEW', [
                {
                    to: 'PENDIENTE_COTIZACION',
                    when: [quotes, is('mora-confirmada')],
                    permission: DECIDE_CARTERA,
                    label: TO_QUOTE_LABEL,
                },
                { to: 'PENDIENTE_COTIZACION', when: [quotes], label: TO_QUOTE_LABEL },
                {
                    to: 'PROGRAMADA',
                    when: [is('mora-confirmada')],
                    permission: DECIDE_CARTERA,
                    requires: ['CLIENTE_VERIFICADO'],
                    label: TO_SCHEDULING_LABEL,
                },
                { to: 'PROGRAMADA', requires: ['CLIENTE_VERIFICADO'], label: TO_SCHEDULING_LABEL },
            ]),
            ...exits('PENDIENTE', 'BLOCK', [{ to: 'BLOQUEADA', reason: true, label: 'Bloqueada' }]),
            ...close('PENDIENTE'),
            ...reject('PENDIENTE'),

            ...exits('BLOQUEADA', 'CREDIT_APPROVE', [
                { to: 'PENDIENTE_COTIZACION', when: [quotes, is('mora-confirmada')], permission: DECIDE_CARTERA, reason: true },
                { to: 'PROGRAMADA', when: [is('mora-confirmada')], permission: DECIDE_CARTERA, reason: true },
            ]),
            ...exits('BLOQUEADA', 'TO_QUOTE', [
                {
                    to: 'PENDIENTE_COTIZACION',
                    when: [quotes, is('mora-confirmada')],
                    permission: DECIDE_CARTERA,
                    reason: true,
                    label: TO_QUOTE_LABEL,
                },
                { to: 'PENDIENTE_COTIZACION', when: [quotes], reason: true, label: TO_QUOTE_LABEL },
            ]),
            ...exits('BLOQUEADA', 'TO_SCHEDULING', [
                {
                    to: 'PROGRAMADA',
                    when: [is('mora-confirmada')],
                    permission: DECIDE_CARTERA,
                    requires: ['CLIENTE_VERIFICADO'],
                    reason: true,
                    label: TO_SCHEDULING_LABEL,
                },
                { to: 'PROGRAMADA', requires: ['CLIENTE_VERIFICADO'], reason: true, label: TO_SCHEDULING_LABEL },
            ]),
            ...exits('BLOQUEADA', 'REJECT', [
                {
                    to: 'RECHAZADA',
                    when: [is('mora-confirmada')],
                    permission: DECIDE_CARTERA,
                    reason: true,
                    label: 'Rechazada',
                },
                { to: 'RECHAZADA', reason: true, label: 'Rechazada' },
            ]),
            ...close('BLOQUEADA'),

            ...exits('PENDIENTE_COTIZACION', 'QUOTE_SEND', [
                { to: 'COTIZADA', requires: ['TARIFAS', 'EJES', 'CORREO_PORTAL'] },
            ]),
            ...close('PENDIENTE_COTIZACION'),
            ...reject('PENDIENTE_COTIZACION'),

            ...exits('COTIZADA', 'CLIENT_ACCEPT', [
                { to: 'PENDIENTE_CREACION_SIESA', when: [not('cliente-verificado')], requires: ['CONTRATO_FIRMADO'] },
                { to: 'PROGRAMADA', requires: ['CONTRATO_FIRMADO'] },
            ]),
            ...exits('COTIZADA', 'CLIENT_REJECT', [{ to: 'RECHAZADA_CLIENTE', reason: true }]),
            ...close('COTIZADA'),
            ...reject('COTIZADA'),

            ...exits('RECHAZADA_CLIENTE', 'REQUOTE', [
                {
                    to: 'PENDIENTE_COTIZACION',
                    when: [quotes],
                    reason: true,
                    loop: true,
                    label: 'Renegociar (pendiente de cotizar)',
                },
            ]),
            ...reject('RECHAZADA_CLIENTE'),

            ...exits('PENDIENTE_CREACION_SIESA', 'ERP_CLIENT_CREATED', [
                {
                    to: 'BLOQUEADA',
                    when: [not('cartera-al-dia')],
                    requires: ['CLIENTE_EN_SIESA', 'CARTERA_CONSULTADA'],
                    permission: VALIDATE_CLIENT,
                    loop: true,
                },
                { to: 'PROGRAMADA', requires: ['CLIENTE_EN_SIESA', 'CARTERA_CONSULTADA'], permission: VALIDATE_CLIENT },
            ]),
            ...close('PENDIENTE_CREACION_SIESA'),
            ...reject('PENDIENTE_CREACION_SIESA'),

            ...exits('PROGRAMADA', 'START_EXECUTION', [{ to: 'EN_EJECUCION', when: [is('viaje-finalizado')] }]),
            ...exits('PROGRAMADA', 'BACK_TO_QUOTE', [
                {
                    to: 'PENDIENTE_COTIZACION',
                    when: [quotes],
                    requires: ['PENDIENTE_PROGRAMACION', 'SIN_SERVICIOS'],
                    reason: true,
                    loop: true,
                    label: 'Volver a cotización',
                },
            ]),
            ...close('PROGRAMADA', [SERVICES_IDLE]),
            ...reject('PROGRAMADA'),

            ...close('EN_EJECUCION', [SERVICES_IDLE]),

            ...exits('CERRADA', 'REOPEN', [
                {
                    to: 'PENDIENTE_COTIZACION',
                    when: [quotes],
                    requires: ['SIN_SERVICIOS'],
                    permission: REOPEN,
                    reason: true,
                    loop: true,
                    label: TO_QUOTE_LABEL,
                },
            ]),
        ],
    } satisfies WorkflowDefinition,
} as const;

export const ORDER_WORKFLOW_TEMPLATES = [ORDER_WORKFLOW_CURRENT_TEMPLATE] as const;
