import type {
    ClientPortalWeighingLink,
    CollectionEvidence,
    QuoteAuthorizationDocuments,
    WasteRequest,
    WasteRequestDocument,
    WasteRequestStatus,
} from '@repo/shared';
import { AlarmClock, AlertTriangle, CheckCircle2, Clock, FileText, XCircle } from 'lucide-react';

export type LabeledRow = { label: string; value: string };

export type StatusPresentation = {
    icon: typeof Clock;
    heading: string;
    description: string;
    tone: 'neutral' | 'amber' | 'primary' | 'destructive';
};

export type PortalDetailViewProps = {
    wasteRequest: WasteRequest;
    collectionEvidence?: CollectionEvidence | null;
    weighing?: ClientPortalWeighingLink | null;
    documents?: WasteRequestDocument[];
    approvalDocuments?: { label: string; url: string }[];
    itemRows: LabeledRow[];
    pickupRows: LabeledRow[];
    quoteRows: LabeledRow[];
    responding: boolean;
    quoteDocuments?: QuoteAuthorizationDocuments;
    uploadingQuoteDocumentKind: string | null;
    onUploadQuoteDocument: (documentKind: string, file: File) => void;
    acceptBlockedNotice: string | null;
    onAccept: () => void;
    onReject: (reason: string) => void;
};

export const statusToneClasses: Record<StatusPresentation['tone'], string> = {
    neutral: 'bg-muted text-muted-foreground',
    amber: 'bg-amber-500/15 text-amber-700 dark:text-amber-400',
    primary: 'bg-primary/15 text-primary',
    destructive: 'bg-destructive/12 text-destructive',
};

export function statusPresentation(wasteRequest: WasteRequest): StatusPresentation {
    if (wasteRequest.overdue) {
        return {
            icon: AlarmClock,
            heading: 'Tu recolección está retrasada',
            description:
                'La fecha programada ya pasó y el servicio aún no se ha realizado. Nuestro equipo te contactará para reprogramarlo.',
            tone: 'destructive',
        };
    }

    if (
        wasteRequest.status === 'BLOQUEADA' &&
        !wasteRequest.clientSiesaVerified &&
        wasteRequest.quoteRespondedAt
    ) {
        return {
            icon: Clock,
            heading: 'Estamos creando tu cuenta',
            description:
                'Recibimos tu autorización. Estamos registrando tus datos para agendar el servicio.',
            tone: 'neutral',
        };
    }

    if (wasteRequest.status === 'PROGRAMADA' && wasteRequest.pendienteDeProgramacion) {
        return {
            icon: Clock,
            heading: 'Estamos programando tu recolección',
            description: 'Aceptaste la cotización. Pronto te confirmaremos la fecha y hora del servicio.',
            tone: 'primary',
        };
    }

    const map: Record<WasteRequestStatus, StatusPresentation> = {
        PENDIENTE: {
            icon: Clock,
            heading: 'Solicitud recibida',
            description: 'Tu solicitud está en revisión, pronto tendrás novedades.',
            tone: 'neutral',
        },
        BLOQUEADA: {
            icon: AlertTriangle,
            heading: 'Solicitud en revisión',
            description: 'Hay un tema de cartera pendiente con tu cuenta. Nuestro equipo te contactará.',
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
            heading: 'Recolección programada',
            description: 'Tu solicitud fue aceptada y está lista para ejecutarse.',
            tone: 'primary',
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
    return map[wasteRequest.status];
}
