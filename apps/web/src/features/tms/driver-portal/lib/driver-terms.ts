import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { DEFAULT_DRIVER_APP_CHECKLIST, type DriverAppChecklistItem } from '@repo/shared';
import { businessTerms } from '../../../../lib/business-terms';
import { driverProfileQueryOptions } from './driver-portal';

export type DriverTerms = {
    wasteEnabled: boolean;
    weighingEnabled: boolean;
    pickup: string;
    pickupTitle: string;
    collecting: string;
    collectingTitle: string;
    startCollection: string;
    collectionLabel: string;
    collectionRecordTitle: string;
    collectionError: string;
    collectionEvidenceTitle: string;
    confirmCollection: string;
    collectionRecordedTitle: string;
    collectionEvidenceAlt: string;
    item: string;
    itemTitle: string;
    items: string;
    itemTypes: string;
    itemType: string;
    itemTypeTitle: string;
};

export function buildDriverTerms(wasteEnabled: boolean, weighingEnabled: boolean): DriverTerms {
    const shared = businessTerms(wasteEnabled);
    return {
        wasteEnabled,
        weighingEnabled,
        pickup: wasteEnabled ? 'recolección' : 'servicio',
        pickupTitle: wasteEnabled ? 'Recolección' : 'Servicio',
        collecting: wasteEnabled ? 'recolectando' : 'en servicio',
        collectingTitle: wasteEnabled ? 'Recolectando' : 'En servicio',
        startCollection: wasteEnabled ? 'Iniciar recolección' : 'Iniciar servicio',
        collectionLabel: wasteEnabled ? 'Recolección' : 'Servicio',
        collectionRecordTitle: wasteEnabled ? 'Registro de recolección' : 'Registro de servicio',
        collectionError: wasteEnabled ? 'No se pudo registrar la recolección.' : 'No se pudo registrar el servicio.',
        collectionEvidenceTitle: wasteEnabled ? 'Evidencias de la recolección' : 'Evidencias del servicio',
        confirmCollection: wasteEnabled ? 'Confirmar recolección' : 'Confirmar servicio',
        collectionRecordedTitle: wasteEnabled ? 'Recolección registrada.' : 'Servicio registrado.',
        collectionEvidenceAlt: wasteEnabled ? 'de la recolección' : 'del servicio',
        item: shared.item,
        itemTitle: shared.itemTitle,
        items: shared.items,
        itemTypes: shared.itemTypes,
        itemType: shared.itemType,
        itemTypeTitle: shared.itemTypeTitle,
    };
}

export function useDriverTerms(): DriverTerms {
    const { data: profile } = useQuery(driverProfileQueryOptions());
    const wasteEnabled = profile?.organization.wasteEnabled ?? true;
    const modules: readonly string[] | undefined = profile?.organization.modules;
    const weighingEnabled = Array.isArray(modules) ? modules.includes('WEIGHING') : true;
    return useMemo(() => buildDriverTerms(wasteEnabled, weighingEnabled), [wasteEnabled, weighingEnabled]);
}

export function useDriverChecklist(): DriverAppChecklistItem[] {
    const { data: profile } = useQuery(driverProfileQueryOptions());
    return profile?.organization.driverApp?.checklist ?? DEFAULT_DRIVER_APP_CHECKLIST;
}
