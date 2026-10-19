import { useState } from 'react';
import { createFileRoute, useRouter } from '@tanstack/react-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2, Plus } from 'lucide-react';
import { authClient } from '../lib/auth-client';
import { switchOrganization } from '../lib/organization';
import { usePermissions } from '../lib/permissions';
import { useOnlineStatus } from '../hooks/use-online-status';
import { requireStaffSession } from '../lib/route-guards';
import { AppLayout } from '../components/AppLayout';
import { OrganizationForm } from '../components/forms/OrganizationForm';
import { Button } from '../components/ui/button';
import { Badge } from '../components/ui/badge';
import { Skeleton } from '../components/ui/skeleton';
import { Alert, AlertDescription } from '../components/ui/alert';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/card';
import { Table, TableHeader, TableRow, TableHead, TableCell } from '../components/ui/table';
import { MotionTableBody, MotionTableRow } from '../components/motion-table';
import { DesktopOnly, RecordCard, RecordCardList } from '../components/record-card';
import { rowFade, rowStagger } from '../lib/motion';
import { ResponsiveDialog, ResponsiveDialogContent } from '@/components/responsive-dialog';
import { RowActions } from '../components/row-actions';

export const Route = createFileRoute('/organizations')({
    beforeLoad: async ({ context }) => {
        await requireStaffSession(context.queryClient);
    },
    component: OrganizationsPage,
});

function OrganizationsPage() {
    const queryClient = useQueryClient();
    const router = useRouter();
    const { isSuperAdmin } = usePermissions();
    const isOnline = useOnlineStatus();
    const { data: organizations, isPending: organizationsLoading } = authClient.useListOrganizations();
    const { data: activeOrganization } = authClient.useActiveOrganization();
    const [showForm, setShowForm] = useState(false);

    const setActive = useMutation({
        mutationFn: (organizationId: string) => switchOrganization(queryClient, router, { organizationId }),
    });

    const switchError = setActive.error as { message?: string } | null;

    return (
        <AppLayout breadcrumbs={[{ label: 'Inicio' }]}>
            <div className="flex flex-wrap items-center justify-between gap-4">
                <h1 className="text-2xl font-semibold text-foreground">Organizaciones</h1>
                {isSuperAdmin && (
                    <Button disabled={!isOnline} onClick={() => setShowForm(true)}>
                        <Plus />
                        Crear organización
                    </Button>
                )}
            </div>

            <ResponsiveDialog open={showForm} onOpenChange={setShowForm}>
                <ResponsiveDialogContent>
                    <OrganizationForm onDone={() => setShowForm(false)} />
                </ResponsiveDialogContent>
            </ResponsiveDialog>

            <Card>
                <CardHeader>
                    <CardTitle>Tus organizaciones</CardTitle>
                </CardHeader>
                <CardContent className="flex flex-col gap-4">
                    {switchError && (
                        <Alert variant="destructive">
                            <AlertCircle />
                            <AlertDescription>
                                {switchError.message ?? 'No se pudo cambiar de organización.'}
                            </AlertDescription>
                        </Alert>
                    )}

                    {organizationsLoading && (
                        <div className="flex flex-col gap-2">
                            <Skeleton className="h-10 w-full" />
                            <Skeleton className="h-10 w-full" />
                        </div>
                    )}

                    {!organizationsLoading && !organizations?.length && (
                        <p className="py-4 text-center text-sm text-muted-foreground">
                            Todavía no tenés organizaciones.
                        </p>
                    )}

                    {!!organizations?.length && (
                        <RecordCardList>
                            {organizations.map((org) => {
                                const isActive = org.id === activeOrganization?.id;
                                return (
                                    <RecordCard
                                        key={org.id}
                                        title={org.name}
                                        subtitle={
                                            <span className="font-mono text-xs">
                                                {org.slug}
                                                {org.nit ? ` · NIT ${org.nit}` : ''}
                                            </span>
                                        }
                                        badge={
                                            <Badge variant={isActive ? 'default' : 'outline'}>
                                                {isActive ? 'Activa' : 'Inactiva'}
                                            </Badge>
                                        }
                                        actions={
                                            !isActive ? (
                                                <RowActions
                                                    label="Acciones de la organización"
                                                    items={[
                                                        {
                                                            label: 'Activar',
                                                            icon: CheckCircle2,
                                                            disabled: setActive.isPending,
                                                            onSelect: () => setActive.mutate(org.id),
                                                        },
                                                    ]}
                                                />
                                            ) : undefined
                                        }
                                    />
                                );
                            })}
                        </RecordCardList>
                    )}

                    {!!organizations?.length && (
                        <DesktopOnly className="rounded-lg border border-border">
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Acciones</TableHead>
                                        <TableHead>Nombre</TableHead>
                                        <TableHead>Slug</TableHead>
                                        <TableHead>NIT</TableHead>
                                        <TableHead>Estado</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <MotionTableBody variants={rowStagger} initial="hidden" animate="visible">
                                    {organizations.map((org) => {
                                        const isActive = org.id === activeOrganization?.id;
                                        return (
                                            <MotionTableRow variants={rowFade} key={org.id}>
                                                <TableCell>
                                                    {!isActive && (
                                                        <RowActions
                                                            label="Acciones de la organización"
                                                            items={[
                                                                {
                                                                    label: 'Activar',
                                                                    icon: CheckCircle2,
                                                                    disabled: setActive.isPending,
                                                                    onSelect: () => setActive.mutate(org.id),
                                                                },
                                                            ]}
                                                        />
                                                    )}
                                                </TableCell>
                                                <TableCell>{org.name}</TableCell>
                                                <TableCell className="font-mono text-xs text-muted-foreground">
                                                    {org.slug}
                                                </TableCell>
                                                <TableCell className="font-mono text-xs text-muted-foreground">
                                                    {org.nit ?? '—'}
                                                </TableCell>
                                                <TableCell>
                                                    <Badge variant={isActive ? 'default' : 'outline'}>
                                                        {isActive ? 'Activa' : 'Inactiva'}
                                                    </Badge>
                                                </TableCell>
                                            </MotionTableRow>
                                        );
                                    })}
                                </MotionTableBody>
                            </Table>
                        </DesktopOnly>
                    )}
                </CardContent>
            </Card>
        </AppLayout>
    );
}
