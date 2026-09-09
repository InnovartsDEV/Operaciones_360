const MINUTE = 60_000;

export const STALE = {
    /** Catálogos y configuración: cambian por acción explícita, rara vez. */
    reference: 30 * MINUTE,
    /** Sesión y permisos: cambian al iniciar sesión o cambiar de organización. */
    session: 5 * MINUTE,
    /** Maestros operativos: vehículos, conductores, asignaciones. */
    operational: 5 * MINUTE,
    /** Datos que cambian durante la jornada: programación, solicitudes. */
    transactional: 30_000,
} as const;
