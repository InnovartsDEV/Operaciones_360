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
    itemType: 'tipo de residuo',
    itemTypes: 'tipos de residuo',
    itemTypeTitle: 'Tipo de residuo',
    itemTariffsTitle: 'Tarifas de residuo',
    itemTariffsDescription: 'Valor por unidad según residuo, tratamiento y unidad de medida.',
    pickup: 'recolección',
    pickupTitle: 'Recolección',
    collecting: 'recolectando',
    pickedUpTitle: 'Recolectada',
    weighedTitle: 'Pesada en planta',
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
    itemType: 'producto',
    itemTypes: 'productos',
    itemTypeTitle: 'Producto',
    itemTariffsTitle: 'Tarifas de producto',
    itemTariffsDescription: 'Valor por unidad según producto y unidad de medida.',
    pickup: 'recogida',
    pickupTitle: 'Recogida',
    collecting: 'recogiendo',
    pickedUpTitle: 'Recogida',
    weighedTitle: 'Pesada',
};

export function businessTerms(wasteEnabled: boolean) {
    return { ...(wasteEnabled ? WASTE_TERMS : GENERIC_TERMS), wasteEnabled };
}

export type BusinessTerms = ReturnType<typeof businessTerms>;

export function useBusinessTerms() {
    return businessTerms(useHasModule('WASTE'));
}
