import type { ReactNode } from 'react';
import type {
    ClientPortalRequestServiceDetail,
    QuoteAuthorizationDocuments,
    WasteRequest,
    WasteRequestDocument,
} from '@repo/shared';
import { isOrderInProgress } from '@repo/shared';
import { AlarmClock, AlertTriangle, CheckCircle2, Clock, FileText, Truck, XCircle } from 'lucide-react';
import { formatWeightKg } from '../../../../lib/weighing';
import { SOFT_TINT_CLASS } from '../../../../lib/tone-colors';
import { WASTE_PORTAL_TERMS, type PortalTerms } from './portal-terms';

export type LabeledRow = { label: string; value: string };

export type StatusPresentation = {
    icon: typeof Clock;
    heading: string;
    description: string;
    tone: 'neutral' | 'amber' | 'primary' | 'destructive';
};

export type PortalDetailViewProps = {
    wasteRequest: WasteRequest;
    serviceDetails?: ClientPortalRequestServiceDetail[];
    documents?: WasteRequestDocument[];
    approvalDocuments?: { label: string; url: string }[];
    itemRows: LabeledRow[];
    pickupRows: LabeledRow[];
    deliveryWindowsSlot?: ReactNode;
    quoteRows: LabeledRow[];
    responding: boolean;
    quoteDocuments?: QuoteAuthorizationDocuments;
    uploadingQuoteDocumentKind: string | null;
    onUploadQuoteDocument: (documentKind: string, file: File) => void;
    acceptBlockedNotice: string | null;
    onAccept: () => void;
    onReject: (reason: string, onDone: () => void) => void;
};

export const statusToneClasses: Record<StatusPresentation['tone'], string> = {
    neutral: 'bg-muted text-muted-foreground',
    amber: SOFT_TINT_CLASS.warning,
    primary: 'bg-primary/15 text-primary',
    destructive: 'bg-destructive/12 text-destructive',
};

export function statusPresentation(
    wasteRequest: WasteRequest,
    organizationName = 'la empresa',
    terms: PortalTerms = WASTE_PORTAL_TERMS,
): StatusPresentation {
    if (wasteRequest.overdue) {
        return {
            icon: AlarmClock,
            heading: `Tu ${terms.pickup} está retrasada`,
            description:
                'La fecha programada ya pasó y el servicio aún no se ha realizado. Nuestro equipo te contactará para reprogramarlo.',
            tone: 'destructive',
        };
    }

    if (
        !wasteRequest.requiresTransport &&
        (wasteRequest.deliveryWindows?.length ?? 0) > 0 &&
        isOrderInProgress(wasteRequest) &&
        wasteRequest.pendienteDeProgramacion
    ) {
        const progress = wasteRequest.progress;
        return {
            icon: Clock,
            heading: 'Programa una nueva franja para entregar lo que falta',
            description:
                progress && progress.requestedKg !== null
                    ? `Ya entregaste ${formatWeightKg(progress.deliveredKg)} de ${formatWeightKg(progress.requestedKg)}. Tu franja de ingreso terminó: solicita una nueva para tu vehículo.`
                    : 'Tu franja de ingreso terminó: solicita una nueva para tu vehículo.',
            tone: 'amber',
        };
    }

    if (wasteRequest.workflowState.category === 'IN_PROGRESS' && wasteRequest.pendienteDeProgramacion) {
        return {
            icon: Clock,
            heading: `Estamos programando la siguiente ${terms.pickup}`,
            description: `Ya pesamos parte de tus ${terms.items}. Pronto te confirmaremos el siguiente vehículo.`,
            tone: 'primary',
        };
    }

    if (wasteRequest.workflowState.category === 'SCHEDULED' && wasteRequest.pendienteDeProgramacion) {
        return {
            icon: Clock,
            heading: `Estamos programando tu ${terms.pickup}`,
            description: wasteRequest.quoteRespondedAt
                ? 'Aceptaste la cotización. Pronto te confirmaremos la fecha y hora del servicio.'
                : 'Tu solicitud está lista para programar. Pronto te confirmaremos la fecha y hora del servicio.',
            tone: 'primary',
        };
    }

    const map: Partial<Record<string, StatusPresentation>> = {
        PENDIENTE: {
            icon: Clock,
            heading: 'Solicitud recibida',
            description: 'Tu solicitud está en revisión, pronto tendrás novedades.',
            tone: 'neutral',
        },
        BLOQUEADA: {
            icon: AlertTriangle,
            heading: 'Solicitud en revisión',
            description: wasteRequest.clientSiesaVerified
                ? 'Hay un tema de cartera pendiente con tu cuenta. Nuestro equipo te contactará.'
                : 'Nuestro equipo comercial está revisando tus datos y documentos.',
            tone: 'amber',
        },
        PENDIENTE_COTIZACION: {
            icon: Clock,
            heading: 'Preparando tu cotización',
            description: 'Estamos calculando el valor de tu servicio.',
            tone: 'neutral',
        },
        COTIZADA: {
            icon: FileText,
            heading: 'Cotización lista',
            description: 'Revisa el valor del servicio y confírmanos si la aceptas.',
            tone: 'primary',
        },
        PROGRAMADA: {
            icon: CheckCircle2,
            heading: `${terms.pickupTitle} programada`,
            description: 'Tu solicitud fue aceptada y está lista para ejecutarse.',
            tone: 'primary',
        },
        EN_EJECUCION: {
            icon: Truck,
            heading: 'Servicio en ejecución',
            description:
                wasteRequest.progress && wasteRequest.progress.deliveredKg > 0
                    ? `Llevamos ${formatWeightKg(wasteRequest.progress.deliveredKg)}${
                          wasteRequest.progress.requestedKg !== null
                              ? ` de ${formatWeightKg(wasteRequest.progress.requestedKg)}`
                              : ''
                      } pesados en planta. Te avisaremos cuando el servicio se complete.`
                    : `Ya pesamos parte de tus ${terms.items} en planta. Te avisaremos cuando el servicio se complete.`,
            tone: 'primary',
        },
        PENDIENTE_CREACION_SIESA: {
            icon: Clock,
            heading: 'Estamos creando tu cuenta',
            description:
                'Recibimos tu autorización. Estamos registrando tus datos en nuestro sistema para agendar el servicio.',
            tone: 'neutral',
        },
        RECHAZADA_CLIENTE: {
            icon: XCircle,
            heading: 'Rechazaste la cotización',
            description: `${organizationName} está revisando tu respuesta y te contactará.`,
            tone: 'amber',
        },
        CERRADA: {
            icon: CheckCircle2,
            heading: 'Solicitud completada',
            description: 'El servicio se cumplió y queda listo para ejecutarse con su frecuencia acordada.',
            tone: 'neutral',
        },
        RECHAZADA: {
            icon: XCircle,
            heading: 'Solicitud rechazada',
            description: wasteRequest.statusReason ?? 'Esta solicitud fue rechazada.',
            tone: 'destructive',
        },
    };
    const stage = wasteRequest.workflowState;
    return (
        map[stage.code] ?? {
            icon: stage.category === 'CANCELLED' ? XCircle : Clock,
            heading: stage.clientName ?? stage.name,
            description: wasteRequest.statusReason ?? 'Te avisaremos cuando tu solicitud avance.',
            tone: stage.category === 'CANCELLED' ? 'destructive' : 'neutral',
        }
    );
}
