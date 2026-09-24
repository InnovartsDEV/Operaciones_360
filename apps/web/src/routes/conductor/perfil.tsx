import { createFileRoute, Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { AlertCircle, Bell, ChevronRight, History, LifeBuoy, MapPin, type LucideIcon } from 'lucide-react';
import { driverProfileQueryOptions, initials } from '../../lib/driver-portal';
import { ApiError } from '../../lib/api-client';
import { DriverKpiPanel } from '../../components/driver-portal/DriverKpiPanel';
import { Alert, AlertDescription } from '../../components/ui/alert';
import { Badge } from '../../components/ui/badge';
import { Skeleton } from '../../components/ui/skeleton';
import { OfflineOrSkeleton } from '../../components/pwa/OfflineOrSkeleton';

export const Route = createFileRoute('/conductor/perfil')({
    component: DriverProfilePage,
});

type ProfileLink = {
    to: '/conductor/notificaciones' | '/conductor/historial' | '/conductor/soporte';
    label: string;
    description: string;
    icon: LucideIcon;
};

const PROFILE_LINKS: ProfileLink[] = [
    {
        to: '/conductor/notificaciones',
        label: 'Notificaciones',
        description: 'Asignaciones y avisos de tus servicios',
        icon: Bell,
    },
    {
        to: '/conductor/historial',
        label: 'Historial de servicios',
        description: 'Servicios que has atendido',
        icon: History,
    },
    {
        to: '/conductor/soporte',
        label: 'Soporte',
        description: 'Contacta a tu coordinación',
        icon: LifeBuoy,
    },
];

function withPrefix(prefix: string, name: string) {
    return name.toLowerCase().startsWith(prefix.toLowerCase()) ? name : `${prefix} ${name}`;
}

function DriverProfilePage() {
    const { data: profile, isPending, error, dataUpdatedAt } = useQuery(driverProfileQueryOptions());

    const zoneLine = profile?.zone?.name
        ? withPrefix('Zona', profile.zone.name)
        : profile?.route?.name
          ? withPrefix('Ruta', profile.route.name)
          : 'Sin zona asignada';

    return (
        <>
            <h1 className="sr-only">Perfil</h1>

            {error && !profile && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>{(error as ApiError).message ?? 'No se pudo cargar tu perfil.'}</AlertDescription>
                </Alert>
            )}

            {isPending && (
                <OfflineOrSkeleton>
                    <div className="flex flex-col gap-4">
                        <Skeleton className="h-20 w-full rounded-xl" />
                        <Skeleton className="h-64 w-full rounded-xl" />
                    </div>
                </OfflineOrSkeleton>
            )}

            <div className="flex flex-col gap-5 md:grid md:grid-cols-[minmax(0,20rem)_minmax(0,1fr)] md:items-start md:gap-6">
                <div className="flex flex-col gap-5">
                    {profile && (
                        <section className="flex items-center gap-4 md:flex-col md:items-start md:rounded-xl md:border md:border-border md:bg-card md:p-5">
                            <div
                                aria-hidden="true"
                                className="flex size-14 shrink-0 items-center justify-center rounded-full bg-primary text-lg font-semibold text-primary-foreground"
                            >
                                {initials(profile.driver.name)}
                            </div>
                            <div className="flex min-w-0 flex-col gap-1">
                                <p className="truncate text-lg font-semibold leading-tight text-foreground">
                                    {profile.driver.name}
                                </p>
                                <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                                    <Badge variant="secondary">{profile.driver.role}</Badge>
                                    <span className="flex min-w-0 items-center gap-1">
                                        <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
                                        <span className="truncate">{zoneLine}</span>
                                    </span>
                                </div>
                            </div>
                        </section>
                    )}

                    <nav
                        aria-label="Opciones del perfil"
                        className="overflow-hidden rounded-xl border border-border bg-card"
                    >
                        <ul className="divide-y divide-border">
                            {PROFILE_LINKS.map(({ to, label, description, icon: Icon }) => (
                                <li key={to}>
                                    <Link
                                        to={to}
                                        className="flex min-h-16 items-center gap-3 px-4 py-3 transition-colors outline-none hover:bg-muted/60 focus-visible:bg-muted active:bg-muted"
                                    >
                                        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground">
                                            <Icon className="size-4.5" aria-hidden="true" />
                                        </span>
                                        <span className="flex min-w-0 flex-1 flex-col">
                                            <span className="text-sm font-medium text-foreground">{label}</span>
                                            <span className="truncate text-xs text-muted-foreground">
                                                {description}
                                            </span>
                                        </span>
                                        <ChevronRight
                                            className="size-4 shrink-0 text-muted-foreground"
                                            aria-hidden="true"
                                        />
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    </nav>
                </div>
                {profile && (
                    <div className="order-first md:order-none">
                        <DriverKpiPanel kpis={profile.kpis} updatedAt={dataUpdatedAt} />
                    </div>
                )}
            </div>
        </>
    );
}
