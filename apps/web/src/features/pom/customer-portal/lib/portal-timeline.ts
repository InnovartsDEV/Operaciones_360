import {
    CLIENT_DELIVERY_PENDING_LABEL,
    deliveryWindowApprovedTimelineText,
    scheduledVehicleCount,
    isOrderInProgress,
    type WasteRequest,
    type WasteRequestDocument,
    type WasteRequestService,
} from '@repo/shared';
import { formatDateOnly } from '../../../../lib/date-only';
import { formatWeightKg } from '../../../../lib/weighing';
import { portalDateTime } from '../../../../lib/portal';
import { statusPresentation } from './portal-status';
import { WASTE_PORTAL_TERMS, type PortalTerms } from './portal-terms';

export type TimelineStepState = 'done' | 'current' | 'pending' | 'warning' | 'error';

export type TimelineStepKey =
    | 'recibida'
    | 'cotizada'
    | 'aceptada'
    | 'programada'
    | 'en_camino'
    | 'recolectada'
    | 'pesada'
    | 'completada'
    | 'ingresos';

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

function serviceLabel(service: WasteRequestService): string {
    const match = service.pickupTime?.match(/^(\d{1,2}):(\d{2})/);
    if (!match) return formatDateOnly(service.serviceDate);
    const [year, month, day] = service.serviceDate.slice(0, 10).split('-').map(Number);
    return scheduledDateTimeFormatter.format(new Date(year, month - 1, day, Number(match[1]), Number(match[2])));
}

function scheduledLabel(services: WasteRequestService[]): string | null {
    if (services.length === 0) return null;
    const first = [...services].sort((a, b) =>
        `${a.serviceDate} ${a.pickupTime ?? ''}`.localeCompare(`${b.serviceDate} ${b.pickupTime ?? ''}`),
    )[0];
    const label = serviceLabel(first);
    return services.length > 1 ? `${label} (${services.length} vehículos)` : label;
}

function latestOf(values: (string | null)[]): string | null {
    const present = values.filter((value): value is string => !!value).sort();
    return present.length > 0 ? present[present.length - 1] : null;
}

function isCollected(service: WasteRequestService): boolean {
    return !!service.completedAt || service.status === 'PENDIENTE_INGRESO' || service.status === 'EJECUTADO';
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
    organizationName = 'la empresa',
    terms: PortalTerms = WASTE_PORTAL_TERMS,
): TimelineStep[] {
    const active = wasteRequest.services.filter((service) => service.status !== 'CANCELADO');
    const vehicleCount = scheduledVehicleCount(active);
    const vehiclesSuffix = vehicleCount > 1 ? ` (${vehicleCount} vehículos)` : '';
    const status = wasteRequest.status;
    const category = wasteRequest.workflowState.category;
    const closed = category === 'COMPLETED';
    const inProgress = isOrderInProgress(wasteRequest);
    const transport = wasteRequest.requiresTransport;
    const windows = transport ? [] : (wasteRequest.deliveryWindows ?? []);
    const activeWindows = windows.filter((window) => window.status === 'ACTIVA');
    const shownWindow = activeWindows[0] ?? windows[windows.length - 1] ?? null;
    const scheduled = scheduledLabel(active);
    const quoteDate = latestQuoteDate(documents);
    const accepted =
        (!!wasteRequest.quoteRespondedAt && category !== 'CANCELLED' && status !== 'RECHAZADA_CLIENTE') ||
        inProgress ||
        closed;
    const withoutQuote =
        !wasteRequest.quoteRespondedAt && !quoteDate && (inProgress || closed);
    const isScheduled =
        (inProgress && active.length > 0 && (!wasteRequest.pendienteDeProgramacion || category === 'IN_PROGRESS')) ||
        (inProgress && activeWindows.length > 0) ||
        closed;
    const onTheWay = active.some(
        (service) =>
            !!service.startedAt ||
            !!service.arrivedAt ||
            service.status === 'EN_RUTA' ||
            service.status === 'RECOLECTANDO',
    );
    const collected = active.length > 0 && active.every(isCollected);
    const arrived = active.some((service) => !!service.arrivedAt || service.status === 'RECOLECTANDO');
    const weighed =
        windows.length > 0
            ? closed ||
              (!!wasteRequest.progress &&
                  wasteRequest.progress.requestedKg !== null &&
                  wasteRequest.progress.deliveredKg >= wasteRequest.progress.requestedKg)
            : active.length > 0 && active.every((service) => !!service.weighedAt);
    const windowEntries = windows.flatMap((window) => window.entries);
    const weighedEntries = windowEntries.filter((entry) => entry.allocatedKg !== null);
    const lastEntryDate = latestOf(weighedEntries.map((entry) => entry.serviceDate));
    const windowProgress = wasteRequest.progress;
    const windowKgText = windowProgress
        ? windowProgress.requestedKg !== null
            ? `${formatWeightKg(windowProgress.deliveredKg)} de ${formatWeightKg(windowProgress.requestedKg)}`
            : formatWeightKg(windowProgress.deliveredKg)
        : null;
    const ingresosText = `${weighedEntries.length} ${weighedEntries.length === 1 ? 'ingreso' : 'ingresos'}${windowKgText ? ` · ${windowKgText}` : ''}.`;
    const ingresoDrafts: StepDraft[] =
        windows.length > 0
            ? [
                  {
                      key: 'ingresos',
                      reached: weighedEntries.length > 0,
                      date: lastEntryDate ? formatDateOnly(lastEntryDate) : null,
                      title: terms.wasteEnabled ? 'Ingresos a planta' : 'Ingresos',
                      doneText: ingresosText,
                      currentText:
                          weighedEntries.length > 0 ? ingresosText : 'Esperamos el primer ingreso de tu vehículo.',
                  },
              ]
            : [];
    const windowText = shownWindow
        ? deliveryWindowApprovedTimelineText(
              formatDateOnly(shownWindow.startDate),
              formatDateOnly(shownWindow.endDate),
              shownWindow.startTime,
              shownWindow.endTime,
          )
        : null;
    const weighedAt = latestOf(active.map((service) => service.weighedAt));
    const progress = wasteRequest.progress;
    const partialWeighText =
        progress && progress.deliveredKg > 0
            ? progress.requestedKg !== null
                ? `Llevamos ${formatWeightKg(progress.deliveredKg)} de ${formatWeightKg(progress.requestedKg)} pesados ${terms.siteIn}.`
                : `Llevamos ${formatWeightKg(progress.deliveredKg)} pesados ${terms.siteIn}.`
            : null;
    const collectedAt = latestOf(active.map((service) => service.completedAt));
    const onTheWayAt = latestOf(active.map((service) => service.arrivedAt ?? service.startedAt));
    const deliveryProposal = transport ? null : (wasteRequest.deliveryProposal ?? null);
    const deliveryPendingText =
        deliveryProposal?.status === 'PENDIENTE'
            ? `Esperando aprobación de ${organizationName}.`
            : deliveryProposal?.status === 'RECHAZADA'
              ? `${organizationName} no aprobó la entrega: ${deliveryProposal.rejectionReason ?? 'sin motivo indicado'}.`
              : terms.wasteEnabled
                ? 'Estamos agendando la entrega en planta.'
                : 'Estamos agendando la entrega.';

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
            reached: !!quoteDate || accepted || category === 'QUOTED',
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
            date: shownWindow ? formatDateOnly(shownWindow.startDate) : scheduled,
            title: 'Programada',
            doneText: windowText
                ? windowText
                : transport
                ? `${terms.pickupTitle} programada${scheduled ? ` para ${scheduled}` : ''}.`
                : `${terms.wasteEnabled ? 'Entrega en planta' : 'Entrega'} programada${scheduled ? ` para ${scheduled}` : ''}.`,
            currentText: transport ? `Estamos agendando tu ${terms.pickup}.` : deliveryPendingText,
        },
        ...(transport
            ? ([
                  {
                      key: 'en_camino',
                      reached: onTheWay,
                      date: formatTimestamp(onTheWayAt),
                      title: arrived ? 'En sitio' : 'En camino',
                      doneText: arrived
                          ? 'El conductor llegó a tu dirección.'
                          : 'El conductor salió hacia tu dirección.',
                      currentText: 'El conductor saldrá hacia tu dirección el día programado.',
                  },
                  {
                      key: 'recolectada',
                      reached: collected,
                      date: formatTimestamp(collectedAt),
                      title: terms.pickedUpTitle,
                      doneText: `Recogimos tus ${terms.items}${vehiclesSuffix}.`,
                      currentText: arrived
                          ? `El conductor está ${terms.collecting} tus ${terms.items}.`
                          : 'El conductor va camino a tu dirección.',
                  },
              ] satisfies StepDraft[])
            : []),
        ...ingresoDrafts,
        {
            key: 'pesada',
            reached: weighed,
            date: formatTimestamp(weighedAt),
            title: terms.weighedTitle,
            doneText: `Tus ${terms.items} se pesaron ${terms.siteIn}${vehiclesSuffix}.`,
            currentText:
                partialWeighText ??
                (transport
                    ? `Tus ${terms.items} van camino ${terms.siteTo} para su pesaje.`
                    : `Esperamos tus ${terms.items} ${terms.siteIn} para su pesaje.`),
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

    if (category === 'CANCELLED') {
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
            description: `${transport ? `La ${terms.pickup}` : terms.wasteEnabled ? 'La entrega en planta' : 'La entrega'} estaba programada para ${scheduled ?? 'una fecha que ya pasó'} y aún no se ha realizado.`,
            date: scheduled,
            state: 'error',
        };
        return steps;
    }

    if (status === 'RECHAZADA_CLIENTE') {
        const presentation = statusPresentation(wasteRequest, undefined, terms);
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
        const presentation = statusPresentation(wasteRequest, undefined, terms);
        steps[current] = {
            ...step,
            description: `${presentation.heading}. ${presentation.description}`,
        };
        return steps;
    }

    if (status === 'BLOQUEADA') {
        const presentation = statusPresentation(wasteRequest, undefined, terms);
        steps[current] = {
            ...step,
            title: `${step.title} · En revisión`,
            description: `${presentation.heading}. ${presentation.description}`,
            state: 'warning',
        };
    }

    return steps;
}
