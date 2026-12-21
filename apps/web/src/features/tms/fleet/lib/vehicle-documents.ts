import type { VehicleDocumentStatus, VehicleDocumentView } from '@repo/shared';

export const VEHICLE_DOCUMENT_MAX_BYTES = 10 * 1024 * 1024;

export const VEHICLE_DOCUMENT_ACCEPT = '.pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png';

const ALLOWED_MIME_TYPES = new Set(['application/pdf', 'image/jpeg', 'image/png']);
const ALLOWED_EXTENSIONS = /\.(pdf|jpe?g|png)$/i;

export type VehicleDocumentUploadInput = { file: File; expiresAt?: string | null };

export function validateVehicleDocumentFile(file: File): string | null {
    const typeOk = ALLOWED_MIME_TYPES.has(file.type) || (!file.type && ALLOWED_EXTENSIONS.test(file.name));
    if (!typeOk) return 'Solo se permiten archivos PDF, JPG o PNG.';
    if (file.size > VEHICLE_DOCUMENT_MAX_BYTES) return 'El archivo supera el tamaño máximo de 10 MB.';
    return null;
}

export function buildVehicleDocumentForm({ file, expiresAt }: VehicleDocumentUploadInput) {
    const formData = new FormData();
    formData.append('file', file);
    if (expiresAt) formData.append('expiresAt', expiresAt);
    return formData;
}

const EXPIRY_FORMATTER = new Intl.DateTimeFormat('es-CO', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
});

export function formatExpiryDate(isoDate: string) {
    return EXPIRY_FORMATTER.format(new Date(`${isoDate}T00:00:00.000Z`));
}

function pluralDays(days: number) {
    return days === 1 ? '1 día' : `${days} días`;
}

export function vehicleDocumentStatusLabel(document: Pick<VehicleDocumentView, 'status' | 'daysRemaining'>) {
    const days = document.daysRemaining;
    switch (document.status) {
        case 'VIGENTE':
            return 'Vigente';
        case 'POR_VENCER':
            if (days === null) return 'Por vencer';
            return days <= 0 ? 'Vence hoy' : `Vence en ${pluralDays(days)}`;
        case 'VENCIDO':
            if (days === null) return 'Vencido';
            return days === 0 ? 'Vencido hoy' : `Vencido hace ${pluralDays(Math.abs(days))}`;
        default:
            return 'Sin cargar';
    }
}

export const VEHICLE_DOCUMENT_STATUS_CLASS: Record<VehicleDocumentStatus, string> = {
    VIGENTE: 'border-transparent bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300',
    POR_VENCER: 'border-transparent bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300',
    VENCIDO: 'border-transparent bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300',
    SIN_DOCUMENTO: 'border-transparent bg-muted text-muted-foreground',
};

export type VehicleDocumentTrafficLevel = 'green' | 'yellow' | 'red';

export const VEHICLE_DOCUMENT_TRAFFIC_CLASS: Record<VehicleDocumentTrafficLevel, string> = {
    green: VEHICLE_DOCUMENT_STATUS_CLASS.VIGENTE,
    yellow: VEHICLE_DOCUMENT_STATUS_CLASS.POR_VENCER,
    red: VEHICLE_DOCUMENT_STATUS_CLASS.VENCIDO,
};

export const VEHICLE_DOCUMENT_TRAFFIC_DOT_CLASS: Record<VehicleDocumentTrafficLevel, string> = {
    green: 'bg-green-500',
    yellow: 'bg-amber-500',
    red: 'bg-red-500',
};

export function summarizeVehicleDocumentsTraffic(documents: VehicleDocumentView[] | undefined): {
    level: VehicleDocumentTrafficLevel;
    label: string;
} {
    const list = documents ?? [];
    if (list.some((d) => d.status === 'VENCIDO')) return { level: 'red', label: 'doc: expirados' };
    const missingRequired = list.some((d) => d.required !== false && d.status === 'SIN_DOCUMENTO');
    if (missingRequired) {
        return { level: 'yellow', label: 'doc: faltan documentos' };
    }
    return { level: 'green', label: 'doc: al día' };
}

const STATUS_SEVERITY: Record<VehicleDocumentStatus, number> = {
    VIGENTE: 0,
    POR_VENCER: 1,
    SIN_DOCUMENTO: 2,
    VENCIDO: 3,
};

function effectiveStatus(document: VehicleDocumentView): VehicleDocumentStatus {
    if (document.required === false && document.status === 'SIN_DOCUMENTO') return 'VIGENTE';
    return document.status;
}

export function summarizeVehicleDocuments(documents: VehicleDocumentView[] | undefined) {
    const list = documents ?? [];
    if (list.length === 0) return { status: 'SIN_DOCUMENTO' as VehicleDocumentStatus, label: 'Sin documentos' };
    const expired = list.filter((d) => d.status === 'VENCIDO').length;
    const expiring = list.filter((d) => d.status === 'POR_VENCER').length;
    const missing = list.filter((d) => d.required !== false && d.status === 'SIN_DOCUMENTO').length;
    const worst = list.reduce<VehicleDocumentStatus>(
        (acc, d) => (STATUS_SEVERITY[effectiveStatus(d)] > STATUS_SEVERITY[acc] ? effectiveStatus(d) : acc),
        'VIGENTE',
    );
    let label = 'Al día';
    if (expired > 0) label = expired === 1 ? '1 vencido' : `${expired} vencidos`;
    else if (missing > 0) label = missing === 1 ? '1 sin cargar' : `${missing} sin cargar`;
    else if (expiring > 0) label = expiring === 1 ? '1 por vencer' : `${expiring} por vencer`;
    return { status: worst, label };
}
