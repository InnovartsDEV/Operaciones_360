import { createFileRoute } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { AlertCircle, LifeBuoy, Mail } from 'lucide-react';
import { driverSupportQueryOptions, initials } from '../../lib/driver-portal';
import { ApiError } from '../../lib/api-client';
import { DriverSubpageHeader } from '../../components/driver-portal/DriverSubpageHeader';
import { Alert, AlertDescription } from '../../components/ui/alert';
import { Button } from '../../components/ui/button';
import { Skeleton } from '../../components/ui/skeleton';
import { OfflineOrSkeleton } from '../../components/pwa/OfflineOrSkeleton';

export const Route = createFileRoute('/conductor/soporte')({
    component: DriverSupportPage,
});

function DriverSupportPage() {
    const { data: support, isPending, error } = useQuery(driverSupportQueryOptions());

    return (
        <>
            <DriverSubpageHeader
                title="Soporte"
                description={
                    support?.organizationName
                        ? `Si tienes un problema con un servicio o con la app, escribe a la coordinación de ${support.organizationName}.`
                        : 'Si tienes un problema con un servicio o con la app, escribe a tu coordinación.'
                }
            />

            {error && !support && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {(error as ApiError).message ?? 'No se pudo cargar la información de soporte.'}
                    </AlertDescription>
                </Alert>
            )}

            {isPending && (
                <OfflineOrSkeleton>
                    <Skeleton className="h-32 w-full rounded-xl" />
                </OfflineOrSkeleton>
            )}

            {support && support.contacts.length === 0 && (
                <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border px-6 py-12 text-center">
                    <LifeBuoy className="size-8 text-muted-foreground" aria-hidden="true" />
                    <p className="text-sm text-muted-foreground">
                        No hay contactos de coordinación configurados. Comunícate con tu supervisor.
                    </p>
                </div>
            )}

            {support && support.contacts.length > 0 && (
                <ul className="grid gap-3 md:grid-cols-2">
                    {support.contacts.map((contact) => (
                        <li
                            key={contact.email}
                            className="flex items-center gap-3 rounded-xl border border-border bg-card p-4"
                        >
                            <span
                                aria-hidden="true"
                                className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted text-sm font-semibold text-foreground"
                            >
                                {initials(contact.name)}
                            </span>
                            <div className="flex min-w-0 flex-1 flex-col">
                                <span className="truncate text-sm font-medium text-foreground">{contact.name}</span>
                                <span className="truncate text-xs text-muted-foreground">{contact.email}</span>
                            </div>
                            <Button asChild variant="outline" size="icon" aria-label={`Escribir a ${contact.name}`}>
                                <a href={`mailto:${contact.email}`}>
                                    <Mail />
                                </a>
                            </Button>
                        </li>
                    ))}
                </ul>
            )}
        </>
    );
}
