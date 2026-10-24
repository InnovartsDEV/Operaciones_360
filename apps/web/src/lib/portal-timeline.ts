import { CLIENT_DELIVERY_PENDING_LABEL, type WasteRequest, type WasteRequestDocument } from '@repo/shared';
import { formatDateOnly } from './date-only';
import { portalDateTime } from './portal';
import { statusPresentation } from './portal-status';

export type TimelineStepState = 'done' | 'current' | 'pending' | 'warning' | 'error';

export type TimelineStepKey =
    | 'recibida'
    | 'cotizada'
    | 'aceptada'
    | 'programada'
    | 'en_camino'
    | 'recolectada'
    | 'pesada'
    | 'completada';

export type TimelineStep = {
    key: TimelineStepKey;
    title: string;
    description: string | null;
    date: string | null;
    state: TimelineStepState;
};

type StepDraft = {
    key: TimelineStepKey;
    reached: boolean;
    date: string | null;
    title: string;
    doneText: string;
    currentText: string;
};

function formatTimestamp(value: string | null | undefined): string | null {
    return value ? portalDateTime.format(new Date(value)) : null;
}

const scheduledDateTimeFormatter = new Intl.DateTimeFormat('es-CO', { dateStyle: 'medium', timeStyle: 'short' });

function scheduledLabel(wasteRequest: WasteRequest): string | null {
    if (!wasteRequest.scheduledPickupDate) return null;
    const match = wasteRequest.scheduledPickupTime?.match(/^(\d{1,2}):(\d{2})/);
    if (!match) return formatDateOnly(wasteRequest.scheduledPickupDate);
    const [year, month, day] = wasteRequest.scheduledPickupDate.slice(0, 10).split('-').map(Number);
    return scheduledDateTimeFormatter.format(new Date(year, month - 1, day, Number(match[1]), Number(match[2])));
}

function latestQuoteDate(documents: WasteRequestDocument[] | undefined): string | null {
    const quotes = (documents ?? [])
        .filter((doc) => doc.documentKind === 'COTIZACION')
        .map((doc) => doc.uploadedAt)
        .sort();
    return quotes.length > 0 ? quotes[quotes.length - 1] : null;
}

function isPendingAccountCreation(wasteRequest: WasteRequest): boolean {
    return wasteRequest.status === 'PENDIENTE_CREACION_SIESA';
}

export function buildPortalTimeline(
    wasteRequest: WasteRequest,
    documents?: WasteRequestDocument[],
): TimelineStep[] {
    const progress = wasteRequest.serviceProgress;
    const status = wasteRequest.status;
    const closed = status === 'CERRADA';
    const transport = wasteRequest.requiresTransport;
    const scheduled = scheduledLabel(wasteRequest);
    const quoteDate = latestQuoteDate(documents);
    const accepted =
        (!!wasteRequest.quoteRespondedAt && status !== 'RECHAZADA' && status !== 'RECHAZADA_CLIENTE') ||
        status === 'PROGRAMADA' ||
        closed;
    const withoutQuote =
        !wasteRequest.quoteRespondedAt && !quoteDate && (status === 'PROGRAMADA' || closed);
    const isScheduled =
        (status === 'PROGRAMADA' && !wasteRequest.pendienteDeProgramacion && !!wasteRequest.scheduledPickupDate) ||
        closed;
    const onTheWay =
        !!progress?.startedAt ||
        !!progress?.arrivedAt ||
        progress?.status === 'EN_RUTA' ||
        progress?.status === 'RECOLECTANDO';
    const collected =
        !!progress?.completedAt || progress?.status === 'PENDIENTE_INGRESO' || progress?.status === 'EJECUTADO';
    const arrived = !!progress?.arrivedAt || progress?.status === 'RECOLECTANDO';
    const deliveryProposal = transport ? null : (wasteRequest.deliveryProposal ?? null);
    const deliveryPendingText =
        deliveryProposal?.status === 'PENDIENTE'
            ? 'Esperando aprobación de Bioger.'
            : deliveryProposal?.status === 'RECHAZADA'
              ? `Bioger no aprobó la entrega: ${deliveryProposal.rejectionReason ?? 'sin motivo indicado'}.`
              : 'Estamos agendando la entrega en planta.';

    const drafts: StepDraft[] = [
        {
            key: 'recibida',
            reached: true,
            date: formatTimestamp(wasteRequest.submittedAt),
            title: 'Recibida',
            doneText: 'Recibimos tu solicitud.',
            currentText: 'Recibimos tu solicitud.',
        },
        {
            key: 'cotizada',
            reached: !!quoteDate || accepted || status === 'COTIZADA',
            date: formatTimestamp(quoteDate),
            title: 'Cotizada',
            doneText: 'Te enviamos la cotización del servicio.',
            currentText: 'Estamos revisando tu solicitud y preparando la cotización.',
        },
        {
            key: 'aceptada',
            reached: accepted,
            date: formatTimestamp(wasteRequest.quoteRespondedAt),
            title: 'Aceptada',
            doneText: 'Aceptaste la cotización.',
            currentText: 'Revisa la cotización y confírmanos si la aceptas.',
        },
        {
            key: 'programada',
            reached: isScheduled,
            date: scheduled,
            title: 'Programada',
            doneText: transport
                ? `Recolección programada${scheduled ? ` para ${scheduled}` : ''}.`
                : `Entrega en planta programada${scheduled ? ` para ${scheduled}` : ''}.`,
            currentText: transport ? 'Estamos agendando tu recolección.' : deliveryPendingText,
        },
        ...(transport
            ? ([
                  {
                      key: 'en_camino',
                      reached: onTheWay,
                      date: formatTimestamp(progress?.arrivedAt ?? progress?.startedAt),
                      title: arrived ? 'En sitio' : 'En camino',
                      doneText: arrived
                          ? 'El conductor llegó a tu dirección.'
                          : 'El conductor salió hacia tu dirección.',
                      currentText: 'El conductor saldrá hacia tu dirección el día programado.',
                  },
                  {
                      key: 'recolectada',
                      reached: collected,
                      date: formatTimestamp(progress?.completedAt),
                      title: 'Recolectada',
                      doneText: 'Recogimos tus residuos.',
                      currentText: arrived
                          ? 'El conductor está recolectando tus residuos.'
                          : 'El conductor va camino a tu dirección.',
                  },
              ] satisfies StepDraft[])
            : []),
        {
            key: 'pesada',
            reached: !!progress?.weighedAt,
            date: formatTimestamp(progress?.weighedAt),
            title: 'Pesada en planta',
            doneText: 'Tus residuos se pesaron en el Parque Ambiental.',
            currentText: transport
                ? 'Tus residuos van camino al Parque Ambiental para su pesaje.'
                : 'Esperamos tus residuos en el Parque Ambiental para su pesaje.',
        },
        {
            key: 'completada',
            reached: closed,
            date: closed ? formatTimestamp(wasteRequest.statusChangedAt) : null,
            title: 'Completada',
            doneText: 'Tu servicio quedó completado.',
            currentText: 'Estamos cerrando tu servicio.',
        },
    ];

    if (withoutQuote) {
        drafts.splice(
            0,
            drafts.length,
            ...drafts.filter((draft) => draft.key !== 'cotizada' && draft.key !== 'aceptada'),
        );
    }

    let lastReached = 0;
    drafts.forEach((draft, index) => {
        if (draft.reached) lastReached = index;
    });
    let current = closed ? drafts.length : Math.min(lastReached + 1, drafts.length - 1);
    const programadaIndex = drafts.findIndex((draft) => draft.key === 'programada');
    if (wasteRequest.overdue) current = programadaIndex;
    if (isPendingAccountCreation(wasteRequest)) current = programadaIndex;

    const steps: TimelineStep[] = drafts.map((draft, index) => {
        if (index < current) {
            return { key: draft.key, title: draft.title, description: draft.doneText, date: draft.date, state: 'done' };
        }
        if (index > current) {
            return { key: draft.key, title: draft.title, description: null, date: null, state: 'pending' };
        }
        return { key: draft.key, title: draft.title, description: draft.currentText, date: null, state: 'current' };
    });

    if (current >= steps.length) return steps;
    const step = steps[current];

    if (status === 'RECHAZADA') {
        steps[current] = {
            ...step,
            title: 'Rechazada',
            description: wasteRequest.statusReason ?? 'Esta solicitud fue rechazada.',
            date: formatTimestamp(wasteRequest.statusChangedAt),
            state: 'error',
        };
        return steps.slice(0, current + 1);
    }

    if (wasteRequest.overdue) {
        steps[current] = {
            ...step,
            title: transport ? 'Atrasada' : CLIENT_DELIVERY_PENDING_LABEL,
            description: `${transport ? 'La recolección' : 'La entrega en planta'} estaba programada para ${scheduled ?? 'una fecha que ya pasó'} y aún no se ha realizado.`,
            date: scheduled,
            state: 'error',
        };
        return steps;
    }

    if (status === 'RECHAZADA_CLIENTE') {
        const presentation = statusPresentation(wasteRequest);
        steps[current] = {
            ...step,
            title: 'Cotización rechazada',
            description: `${presentation.heading}. ${presentation.description}`,
            date: formatTimestamp(wasteRequest.statusChangedAt),
            state: 'warning',
        };
        return steps;
    }

    if (status === 'PENDIENTE_CREACION_SIESA') {
        const presentation = statusPresentation(wasteRequest);
        steps[current] = {
            ...step,
            description: `${presentation.heading}. ${presentation.description}`,
        };
        return steps;
    }

    if (status === 'BLOQUEADA') {
        const presentation = statusPresentation(wasteRequest);
        steps[current] = {
            ...step,
            title: `${step.title} · En revisión`,
            description: `${presentation.heading}. ${presentation.description}`,
            state: 'warning',
        };
    }

    return steps;
}
