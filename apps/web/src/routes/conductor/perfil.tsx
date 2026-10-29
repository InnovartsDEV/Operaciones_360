import { createFileRoute, Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import {
    AlertCircle,
    Bell,
    Building2,
    ChevronRight,
    History,
    LifeBuoy,
    Mail,
    MapPin,
    Phone,
    type LucideIcon,
} from 'lucide-react';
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
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-5 md:gap-6">
            <h1 className="sr-only">Perfil</h1>

            {error && !profile && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>{(error as ApiError).message ?? 'No se pudo cargar tu perfil.'}</AlertDescription>
                </Alert>
            )}

            {isPending && (
                <OfflineOrSkeleton>
                    <div className="flex flex-col gap-5 md:gap-6">
                        <Skeleton className="h-36 w-full rounded-xl" />
                        <Skeleton className="h-44 w-full rounded-xl" />
                        <div className="grid gap-3 md:grid-cols-3">
                            <Skeleton className="h-20 w-full rounded-xl" />
                            <Skeleton className="h-20 w-full rounded-xl" />
                            <Skeleton className="h-20 w-full rounded-xl" />
                        </div>
                    </div>
                </OfflineOrSkeleton>
            )}

            {profile && (
                <>
                    <section
                        aria-label="Datos del conductor"
                        className="flex flex-col gap-5 rounded-xl border border-border bg-card p-5 md:flex-row md:items-center md:justify-between md:gap-8 md:p-6"
                    >
                        <div className="flex min-w-0 items-center gap-4">
                            <div
                                aria-hidden="true"
                                className="flex size-16 shrink-0 items-center justify-center rounded-full bg-primary text-xl font-semibold text-primary-foreground md:size-20 md:text-2xl"
                            >
                                {initials(profile.driver.name)}
                            </div>
                            <div className="flex min-w-0 flex-col gap-1.5">
                                <p className="truncate text-xl font-semibold leading-tight text-foreground md:text-2xl">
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
                        </div>

                        <dl className="grid min-w-0 gap-3 border-t border-border pt-4 sm:grid-cols-3 md:w-80 md:shrink-0 md:grid-cols-1 md:border-t-0 md:border-l md:pt-0 md:pl-6">
                            <ProfileInfo icon={Mail} label="Correo" value={profile.driver.email} />
                            <ProfileInfo icon={Phone} label="Teléfono" value={profile.driver.phone ?? 'Sin registrar'} />
                            <ProfileInfo icon={Building2} label="Organización" value={profile.organization.name} />
                        </dl>
                    </section>

                    <DriverKpiPanel kpis={profile.kpis} updatedAt={dataUpdatedAt} />
                </>
            )}

            <nav aria-labelledby="profile-links-title" className="flex flex-col gap-3">
                <h2 id="profile-links-title" className="text-sm font-semibold text-foreground">
                    Accesos rápidos
                </h2>
                <ul className="grid gap-3 md:grid-cols-3">
                    {PROFILE_LINKS.map(({ to, label, description, icon: Icon }) => (
                        <li key={to}>
                            <Link
                                to={to}
                                className="group flex h-full min-h-16 items-center gap-3 rounded-xl border border-border bg-card px-4 py-3 transition-colors outline-none hover:border-primary/40 hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring active:bg-muted"
                            >
                                <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                                    <Icon className="size-5" aria-hidden="true" />
                                </span>
                                <span className="flex min-w-0 flex-1 flex-col">
                                    <span className="text-sm font-medium text-foreground">{label}</span>
                                    <span className="truncate text-xs text-muted-foreground">{description}</span>
                                </span>
                                <ChevronRight
                                    className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
                                    aria-hidden="true"
                                />
                            </Link>
                        </li>
                    ))}
                </ul>
            </nav>
        </div>
    );
}

function ProfileInfo({ icon: Icon, label, value }: { icon: LucideIcon; label: string; value: string }) {
    return (
        <div className="flex min-w-0 items-center gap-3">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                <Icon className="size-4" aria-hidden="true" />
            </span>
            <div className="flex min-w-0 flex-col">
                <dt className="text-xs text-muted-foreground">{label}</dt>
                <dd className="truncate text-sm font-medium text-foreground" title={value}>
                    {value}
                </dd>
            </div>
        </div>
    );
}
