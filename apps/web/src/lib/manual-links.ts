export const MANUAL_BASE_PATH = '/manual/';

const MANUAL_SECTIONS: ReadonlyArray<readonly [prefix: string, anchor: string]> = [
    ['/login', 'ingreso'],
    ['/settings/security', 'ingreso'],
    ['/clients', 'r-comercial'],
    ['/tariffs', 'r-comercial'],
    ['/waste-requests', 'r-solicitudes'],
    ['/delivery-proposals', 'r-solicitudes'],
    ['/route-schedule', 'programacion'],
    ['/vehicles', 'r-rutas'],
    ['/drivers', 'r-rutas'],
    ['/transportation-companies', 'r-rutas'],
    ['/forms', 'r-rutas'],
    ['/fixed-routes', 'r-rutas'],
    ['/weighing', 'bascula'],
    ['/scales', 'bascula'],
    ['/members', 'r-admin'],
    ['/roles', 'r-admin'],
    ['/waste-types', 'r-admin'],
    ['/axle-configurations', 'r-admin'],
    ['/reports', 'r-admin'],
    ['/audit-log', 'r-admin'],
    ['/disposal-sites', 'r-config'],
    ['/treatments', 'r-config'],
    ['/areas', 'r-config'],
    ['/zones', 'r-config'],
    ['/parameters', 'r-config'],
    ['/users', 'r-plataforma'],
    ['/system-settings', 'r-plataforma'],
    ['/companies', 'r-plataforma'],
    ['/my-company', 'r-admin'],
    ['/portal', 'portal'],
    ['/conductor', 'conductor'],
];

function matchesPrefix(pathname: string, prefix: string): boolean {
    return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

export function manualHref(pathname: string): string {
    const section = MANUAL_SECTIONS.find(([prefix]) => matchesPrefix(pathname, prefix));
    return section ? `${MANUAL_BASE_PATH}#${section[1]}` : MANUAL_BASE_PATH;
}
