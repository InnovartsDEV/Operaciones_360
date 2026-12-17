import { formatDateTime } from '@/lib/date-time';
import type { AuditLog } from '@repo/shared';

export type AuditBadgeVariant = 'default' | 'secondary' | 'destructive' | 'outline';

export type AuditChange = { from: unknown; to: unknown };

const ENTITY_TYPE_LABEL: Record<string, string> = {
    Area: 'Área',
    Zone: 'Zona',
    DisposalSite: 'Sitio de disposición',
    WasteType: 'Tipo de residuo',
    DisposalSiteWasteType: 'Tipo de residuo del sitio',
    Scale: 'Báscula',
    Parameter: 'Parámetro',
    ParameterType: 'Tipo de parámetro',
    Member: 'Miembro',
    Role: 'Rol',
    OrganizationCatalogs: 'Catálogos básicos de la organización',
    OrganizationSupportAccess: 'Acceso de soporte',
    OrganizationBranding: 'Marca de la organización',
    User: 'Usuario',
    UserSession: 'Sesión de usuario',
    SystemSettings: 'Configuración del sistema',
    Client: 'Cliente',
    ClientTariff: 'Tarifa de cliente',
    TarifaResiduo: 'Tarifa de residuo',
    TarifaVehiculo: 'Tarifa de vehículo',
    ClienteTarifaResiduo: 'Tarifa de residuo del cliente',
    ClienteTarifaVehiculo: 'Tarifa de vehículo del cliente',
    Treatment: 'Tratamiento',
    TreatmentWasteType: 'Tipo de residuo del tratamiento',
    Tariff: 'Tarifa',
    Vehicle: 'Vehículo',
    AxleConfiguration: 'Configuración de ejes',
    FixedRoute: 'Ruta fija',
    RouteExclusion: 'Exclusión de ruta',
    WasteRequest: 'Solicitud de recolección',
    WasteRequestDraft: 'Borrador de solicitud',
    WasteRequestDocument: 'Documento de solicitud',
    WasteRequestNotificationSettings: 'Configuración de notificaciones',
    SiesaSync: 'Sincronización SIESA',
    ScheduledService: 'Servicio programado',
    DisposalTrip: 'Viaje a disposición final',
    OrganizationWeighingSettings: 'Pesaje en báscula',
};

const ACTION_LABEL: Record<string, { label: string; variant: AuditBadgeVariant }> = {
    created: { label: 'Creación', variant: 'default' },
    updated: { label: 'Actualización', variant: 'secondary' },
    deleted: { label: 'Eliminación', variant: 'destructive' },
    vehicleReassigned: { label: 'Cambio de vehículo', variant: 'secondary' },
    entryRegistered: { label: 'Pesaje lleno', variant: 'secondary' },
    exitRegistered: { label: 'Salida de báscula', variant: 'secondary' },
    weighingEnabled: { label: 'Pesaje activado', variant: 'default' },
    weighingDisabled: { label: 'Pesaje desactivado', variant: 'destructive' },
    scaleAgentUpdated: { label: 'Conexión de báscula', variant: 'secondary' },
    ticketHeaderUpdated: { label: 'Encabezado del tiquete', variant: 'secondary' },
    allocationAdjusted: { label: 'Ajuste de reparto', variant: 'secondary' },
    unloadConfirmed: { label: 'Descarga confirmada', variant: 'secondary' },
    finalizedByUnload: { label: 'Finalizado por descarga', variant: 'default' },
    finalizedOnEntry: { label: 'Finalizado al ingreso', variant: 'default' },
    clientArrivalRegistered: { label: 'Llegada de cliente', variant: 'secondary' },
    negotiatedFromQuote: { label: 'Tarifa negociada en cotización', variant: 'secondary' },
    executionStarted: { label: 'Inicio de ejecución', variant: 'default' },
    mutated: { label: 'Sincronización', variant: 'secondary' },
};

const FIELD_LABELS: Record<string, string> = {
    name: 'Nombre',
    code: 'Código',
    description: 'Descripción',
    active: 'Activo',
    enabled: 'Activo',
    url: 'URL del agente',
    request: 'Mensaje de lectura',
    aesKey: 'Llave AES',
    aesIv: 'IV AES',
    status: 'Estado',
    role: 'Rol',
    email: 'Correo',
    username: 'Usuario',
    displayUsername: 'Usuario (visible)',
    emailVerified: 'Correo verificado',
    banned: 'Suspendido',
    banReason: 'Motivo de suspensión',
    banExpires: 'Suspensión hasta',
    areaId: 'Área',
    zoneId: 'Zona',
    parentId: 'Elemento padre',
    parameterTypeId: 'Tipo de parámetro',
    disposalSiteId: 'Sitio de disposición',
    clientId: 'Cliente',
    tariffId: 'Tarifa',
    tarifaResiduoId: 'Tarifa de residuo',
    tarifaVehiculoId: 'Tarifa de vehículo',
    tratamientoId: 'Tratamiento',
    negotiatedValue: 'Valor negociado',
    validFrom: 'Vigente desde',
    validUntil: 'Vigente hasta',
    lineValue: 'Valor de la línea',
    transportValue: 'Valor del transporte',
    vehicleTariffValue: 'Valor de tarifa de vehículo',
    treatmentId: 'Tratamiento',
    vehicleTypeId: 'Tipo de vehículo',
    measurementUnitId: 'Unidad de medida',
    wasteTypeId: 'Tipo de residuo',
    value: 'Valor',
    tariffValue: 'Valor de tarifa',
    quotedValue: 'Valor cotizado',
    folio: 'Folio',
    paymentTerms: 'Condición de pago',
    creditStudyAuthorized: 'Estudio de crédito autorizado',
    allowOverdueCarteraActions: 'Permitir acciones con cartera',
    overdueCarteraActionsReason: 'Motivo de acciones con cartera',
    overdueCarteraActionsAt: 'Fecha de acciones con cartera',
    overdueCarteraActionsBy: 'Autorizado por (cartera)',
    dataProcessingAccepted: 'Tratamiento de datos aceptado',
    requesterName: 'Razón social o nombre',
    requesterEmail: 'Correo del solicitante',
    requesterPhone: 'Teléfono de contacto',
    requesterRut: 'RUT',
    requesterDocumentNumber: 'Número de identificación',
    requesterDocumentTypeId: 'Tipo de documento',
    isPublicUtility: 'Empresa de servicios públicos',
    nuapCode: 'Código NUAP',
    requiresTransport: 'Requiere transporte',
    pickupAddress: 'Dirección de recolección',
    pickupDepartment: 'Departamento de recolección',
    pickupCity: 'Ciudad de recolección',
    pickupFrequencyId: 'Frecuencia de recolección',
    pickupStartDate: 'Fecha de inicio de recolección',
    pickupWeekdays: 'Días de recolección',
    pickupDate: 'Fecha de recolección',
    driverName: 'Nombre del conductor',
    observations: 'Observaciones',
    reason: 'Motivo',
    permission: 'Permisos',
    assignedMemberId: 'Miembro asignado',
    scheduledVehicleId: 'Vehículo programado',
    maxLoginAttempts: 'Intentos máximos de inicio de sesión',
    lockoutWindowMinutes: 'Minutos de bloqueo',
    sessionExpirationMinutes: 'Minutos de expiración de sesión',
    passwordMinLength: 'Longitud mínima de contraseña',
    items: 'Residuos',
    pickupLat: 'Latitud de recolección',
    pickupLng: 'Longitud de recolección',
    approximateQuantity: 'Cantidad aproximada',
    quotedAt: 'Fecha de cotización',
    submittedAt: 'Fecha de envío',
    scheduledAt: 'Fecha de programación',
    source: 'Origen',
    requiresUnloadConfirmation: 'Exige confirmar la descarga',
    unloadConfirmationRequired: 'Confirmación de descarga exigida',
    unloadedSource: 'Origen de la descarga',
    channel: 'Canal',
    slug: 'Identificador',
    address: 'Dirección',
    phone: 'Teléfono',
    documentNumber: 'Número de identificación',
    documentKind: 'Tipo de documento',
    plate: 'Placa',
    capacity: 'Capacidad',
    fromVehicleId: 'Vehículo con novedad',
    toVehicleId: 'Vehículo alterno',
    serviceIds: 'Servicios trasladados',
    latitude: 'Latitud',
    longitude: 'Longitud',
};

const WEEKDAY_LABEL: Record<string, string> = {
    MONDAY: 'Lunes',
    TUESDAY: 'Martes',
    WEDNESDAY: 'Miércoles',
    THURSDAY: 'Jueves',
    FRIDAY: 'Viernes',
    SATURDAY: 'Sábado',
    SUNDAY: 'Domingo',
};

const ISO_DATE = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}|$)/;

export function entityLabel(entityType: string): string {
    return ENTITY_TYPE_LABEL[entityType] ?? entityType;
}

export function actionInfo(action: string): { label: string; variant: AuditBadgeVariant } {
    const parts = action.split('.');
    const verb = parts[parts.length - 1] ?? action;
    return ACTION_LABEL[verb] ?? { label: action, variant: 'outline' };
}

export function fieldLabel(field: string): string {
    if (FIELD_LABELS[field]) return FIELD_LABELS[field];
    const spaced = field.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase());
    return spaced.trim();
}

const OPAQUE_ID = /^[0-9A-Z]{20,32}$/i;

export type AuditValueNode =
    | { kind: 'text'; text: string; muted?: boolean }
    | { kind: 'id'; short: string; full: string }
    | { kind: 'fields'; fields: [string, AuditValueNode][] }
    | { kind: 'list'; items: AuditValueNode[] };

export function isEmptyAuditValue(value: unknown): boolean {
    if (value === null || value === undefined || value === '') return true;
    if (Array.isArray(value)) return value.length === 0;
    if (typeof value === 'object') return Object.keys(value as object).length === 0;
    return false;
}

function formatPrimitive(value: string | number | boolean): string {
    if (typeof value === 'boolean') return value ? 'Sí' : 'No';
    if (typeof value === 'number') return value.toLocaleString('es-CO');

    if (WEEKDAY_LABEL[value]) return WEEKDAY_LABEL[value];
    if (ISO_DATE.test(value)) {
        if (value.length <= 10) {
            const [year, month, day] = value.split('-').map(Number);
            const local = new Date(year, month - 1, day);
            if (!Number.isNaN(local.getTime())) return local.toLocaleDateString('es-CO');
        }
        const parsed = new Date(value);
        if (!Number.isNaN(parsed.getTime())) return formatDateTime(parsed);
    }
    return value;
}

export function describeAuditValue(value: unknown): AuditValueNode {
    if (isEmptyAuditValue(value)) return { kind: 'text', text: '—', muted: true };

    if (typeof value === 'string' && OPAQUE_ID.test(value)) {
        return { kind: 'id', short: `…${value.slice(-6)}`, full: value };
    }

    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
        return { kind: 'text', text: formatPrimitive(value) };
    }

    if (Array.isArray(value)) {
        const isFlat = value.every(
            (item) => item === null || typeof item !== 'object',
        );
        if (isFlat) {
            return {
                kind: 'text',
                text: value
                    .filter((item) => !isEmptyAuditValue(item))
                    .map((item) => formatPrimitive(item as string | number | boolean))
                    .join(', '),
            };
        }
        return { kind: 'list', items: value.map(describeAuditValue) };
    }

    if (typeof value === 'object') {
        return {
            kind: 'fields',
            fields: Object.entries(value as Record<string, unknown>)
                .filter(([, item]) => !isEmptyAuditValue(item))
                .map(([key, item]) => [key, describeAuditValue(item)]),
        };
    }

    return { kind: 'text', text: String(value) };
}

export function formatAuditValue(value: unknown): string {
    const node = describeAuditValue(value);
    if (node.kind === 'text') return node.text;
    if (node.kind === 'id') return node.short;
    if (node.kind === 'list') return `${node.items.length} elemento(s)`;
    return node.fields.map(([key]) => fieldLabel(key)).join(', ');
}

type AuditMetadata = {
    changes?: Record<string, AuditChange>;
    before?: Record<string, unknown>;
    after?: Record<string, unknown>;
    body?: Record<string, unknown>;
    result?: Record<string, unknown>;
};

export function auditMetadata(entry: AuditLog): AuditMetadata {
    return (entry.metadata ?? {}) as AuditMetadata;
}

export function auditChanges(entry: AuditLog): [string, AuditChange][] {
    const { changes } = auditMetadata(entry);
    if (!changes) return [];
    return Object.entries(changes);
}

export function auditSnapshot(entry: AuditLog): [string, unknown][] {
    const metadata = auditMetadata(entry);
    const source = metadata.after ?? metadata.before ?? metadata.body ?? metadata.result;
    if (!source || typeof source !== 'object') return [];
    return Object.entries(source);
}

export function auditDisplayName(entry: AuditLog): string | null {
    const metadata = auditMetadata(entry);
    const source = metadata.after ?? metadata.before ?? metadata.body ?? metadata.result;
    if (source && typeof source === 'object') {
        for (const key of ['name', 'folio', 'code', 'title']) {
            const value = (source as Record<string, unknown>)[key];
            if (typeof value === 'string' && value.trim()) return value;
        }
    }

    const changes = auditMetadata(entry).changes;
    if (changes) {
        for (const key of ['name', 'folio', 'code', 'title']) {
            const change = changes[key];
            if (change && typeof change.to === 'string' && change.to.trim()) return change.to;
        }
    }

    return null;
}

export function auditChangeSummary(entry: AuditLog): string | null {
    const changes = auditChanges(entry);
    if (changes.length === 0) return null;
    const names = changes.slice(0, 2).map(([field]) => fieldLabel(field).toLowerCase());
    const rest = changes.length - names.length;
    return rest > 0 ? `${names.join(', ')} +${rest}` : names.join(', ');
}
