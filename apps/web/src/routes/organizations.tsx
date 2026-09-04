import { useState } from 'react';
import { createFileRoute, useRouter } from '@tanstack/react-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, Plus } from 'lucide-react';
import { authClient } from '../lib/auth-client';
import { switchOrganization } from '../lib/organization';
import { usePermissions } from '../lib/permissions';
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
import { rowFade, rowStagger } from '../lib/motion';
import { Dialog, DialogContent } from '../components/ui/dialog';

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
                    <Button onClick={() => setShowForm(true)}>
                        <Plus />
                        Crear organización
                    </Button>
                )}
            </div>

            <Dialog open={showForm} onOpenChange={setShowForm}>
                <DialogContent>
                    <OrganizationForm onDone={() => setShowForm(false)} />
                </DialogContent>
            </Dialog>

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
                        <div className="rounded-lg border border-border">
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Nombre</TableHead>
                                        <TableHead>Slug</TableHead>
                                        <TableHead>Estado</TableHead>
                                        <TableHead className="text-right">Acciones</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <MotionTableBody variants={rowStagger} initial="hidden" animate="visible">
                                    {organizations.map((org) => {
                                        const isActive = org.id === activeOrganization?.id;
                                        return (
                                            <MotionTableRow variants={rowFade} key={org.id}>
                                                <TableCell>{org.name}</TableCell>
                                                <TableCell className="font-mono text-xs text-muted-foreground">
                                                    {org.slug}
                                                </TableCell>
                                                <TableCell>
                                                    <Badge variant={isActive ? 'default' : 'outline'}>
                                                        {isActive ? 'Activa' : 'Inactiva'}
                                                    </Badge>
                                                </TableCell>
                                                <TableCell className="text-right">
                                                    {!isActive && (
                                                        <Button
                                                            variant="outline"
                                                            size="sm"
                                                            disabled={setActive.isPending}
                                                            onClick={() => setActive.mutate(org.id)}
                                                        >
                                                            Activar
                                                        </Button>
                                                    )}
                                                </TableCell>
                                            </MotionTableRow>
                                        );
                                    })}
                                </MotionTableBody>
                            </Table>
                        </div>
                    )}
                </CardContent>
            </Card>
        </AppLayout>
    );
}
