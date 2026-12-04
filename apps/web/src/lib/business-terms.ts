import { useHasModule } from './permissions';

const WASTE_TERMS = {
    item: 'residuo',
    items: 'residuos',
    itemTitle: 'Residuo',
    itemsTitle: 'Residuos',
    sitesTitle: 'Celdas de disposición',
    sitesHeading: 'Celdas de disposición final',
    site: 'sitio de disposición',
    siteActions: 'Acciones de la celda',
    requests: 'Solicitudes de recolección',
    newRequest: 'Nueva solicitud de recolección',
    editRequest: 'Editar solicitud de recolección',
    editRequestHint: 'Actualiza los datos del solicitante, los residuos y el transporte.',
};

const GENERIC_TERMS: typeof WASTE_TERMS = {
    item: 'producto',
    items: 'productos',
    itemTitle: 'Producto',
    itemsTitle: 'Productos',
    sitesTitle: 'Lugares',
    sitesHeading: 'Lugares',
    site: 'lugar',
    siteActions: 'Acciones del lugar',
    requests: 'Solicitudes',
    newRequest: 'Nueva solicitud',
    editRequest: 'Editar solicitud',
    editRequestHint: 'Actualiza los datos del solicitante, los productos y el transporte.',
};

export function businessTerms(wasteEnabled: boolean) {
    return { ...(wasteEnabled ? WASTE_TERMS : GENERIC_TERMS), wasteEnabled };
}

export function useBusinessTerms() {
    return businessTerms(useHasModule('WASTE'));
}
