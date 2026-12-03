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
};

export function businessTerms(wasteEnabled: boolean) {
    return { ...(wasteEnabled ? WASTE_TERMS : GENERIC_TERMS), wasteEnabled };
}

export function useBusinessTerms() {
    return businessTerms(useHasModule('WASTE'));
}
