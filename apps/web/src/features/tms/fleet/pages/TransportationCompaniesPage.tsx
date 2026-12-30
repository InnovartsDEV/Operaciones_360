import { statusBadgeClass } from '@/lib/tone-colors';
import { EmptyState } from '@/components/empty-state';
import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { TransportationCompany } from '@repo/shared';
import { Plus, Pencil, Trash2, AlertCircle, Building2, CheckCircle } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../../../../lib/api-client';
import { usePermissions } from '../../../../lib/permissions';
import { AppLayout } from '../../../../components/AppLayout';
import { TransportationCompanyForm, schedulingKeys } from '../../scheduling';
import { StatStrip } from '../../../../components/StatStrip';
import { Button } from '../../../../components/ui/button';
import { Badge } from '../../../../components/ui/badge';
import { Skeleton } from '../../../../components/ui/skeleton';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { Table, TableHeader, TableRow, TableHead, TableCell } from '../../../../components/ui/table';
import { MotionTableBody, MotionTableRow } from '../../../../components/motion-table';
import { DesktopOnly, RecordCard, RecordCardList } from '../../../../components/record-card';
import { TruncatedText } from '../../../../components/truncated-text';
import { rowFade, rowStagger } from '../../../../lib/motion';
import { ResponsiveDialog, ResponsiveDialogContent } from '@/components/responsive-dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '../../../../components/ui/alert-dialog';
import { OfflineOrSkeleton } from '../../../../components/pwa/OfflineOrSkeleton';
import { RowActions } from '../../../../components/row-actions';
import { useOnlineStatus } from '../../../../hooks/use-online-status';

export function TransportationCompaniesPage() {
    const queryClient = useQueryClient();
    const { can } = usePermissions();
    const isOnline = useOnlineStatus();
    const {
        data: companies,
        isPending,
        error,
    } = useQuery({
        queryKey: schedulingKeys.transportationCompanies(),
        queryFn: () => apiClient.get<TransportationCompany[]>('/api/carriers'),
    });

    const [editingCompany, setEditingCompany] = useState<TransportationCompany | null>(null);
    const [showForm, setShowForm] = useState(false);
    const [deleteTarget, setDeleteTarget] = useState<TransportationCompany | null>(null);

    const stats = useMemo(() => {
        if (!companies) return null;
        return [
            {
                value: companies.length,
                label: 'Empresas totales',
                icon: <Building2 className="size-3.5 shrink-0" />,
            },
            {
                value: companies.filter((c) => c.isActive).length,
                label: 'Activas',
                icon: <CheckCircle className="size-3.5 shrink-0" />,
            },
        ];
    }, [companies]);

    function startCreate() {
        setEditingCompany(null);
        setShowForm(true);
    }

    function startEdit(company: TransportationCompany) {
        setEditingCompany(company);
        setShowForm(true);
    }

    const remove = useMutation({
        mutationFn: (id: string) =>
            apiClient.delete<TransportationCompany>(`/api/carriers/${id}`),
        onSuccess: async () => {
            setDeleteTarget(null);
            toast.success('Empresa de transporte eliminada.');
            await queryClient.invalidateQueries({ queryKey: schedulingKeys.transportationCompanies() });
        },
    });

    const toggleActive = useMutation({
        mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
            apiClient.patch<TransportationCompany>(`/api/carriers/${id}/active`, {
                isActive,
            }),
        onSuccess: async () => {
            await queryClient.invalidateQueries({ queryKey: schedulingKeys.transportationCompanies() });
        },
        onError: (error) => {
            toast.error((error as ApiError).message ?? 'No se pudo cambiar el estado.');
        },
    });

    const renderCompanyStatus = (company: TransportationCompany) =>
        can('transportationCompany', 'toggleActive') ? (
            <Badge variant="outline" className={statusBadgeClass(company.isActive)} asChild>
                <button
                    type="button"
                    disabled={toggleActive.isPending}
                    onClick={() =>
                        toggleActive.mutate({
                            id: company.id,
                            isActive: !company.isActive,
                        })
                    }
                >
                    {company.isActive ? 'Activa' : 'Inactiva'}
                </button>
            </Badge>
        ) : (
            <Badge variant="outline" className={statusBadgeClass(company.isActive)}>
                {company.isActive ? 'Activa' : 'Inactiva'}
            </Badge>
        );

    const renderCompanyActions = (company: TransportationCompany) => (
        <RowActions
            label="Acciones de la empresa"
            items={[
                ...(can('transportationCompany', 'update')
                    ? [
                          {
                              label: 'Editar',
                              icon: Pencil,
                              onSelect: () => startEdit(company),
                          },
                      ]
                    : []),
                ...(can('transportationCompany', 'delete')
                    ? [
                          {
                              label: 'Eliminar',
                              icon: Trash2,
                              destructive: true,
                              onSelect: () => setDeleteTarget(company),
                          },
                      ]
                    : []),
            ]}
        />
    );

    return (
        <AppLayout
            breadcrumbs={[
                { label: 'Inicio', to: '/organizations' },
                { label: 'Empresas de transporte' },
            ]}
        >
            <div className="flex flex-wrap items-center justify-between gap-4">
                <h1 className="text-2xl font-semibold text-foreground">Empresas de transporte</h1>
                {can('transportationCompany', 'create') && (
                    <Button disabled={!isOnline} onClick={startCreate}>
                        <Plus />
                        Crear empresa
                    </Button>
                )}
            </div>

            {stats && <StatStrip stats={stats} />}

            <ResponsiveDialog open={showForm} onOpenChange={setShowForm}>
                <ResponsiveDialogContent size="form" className="max-h-[85vh] overflow-y-auto">
                    <TransportationCompanyForm
                        company={editingCompany ?? undefined}
                        onDone={() => setShowForm(false)}
                    />
                </ResponsiveDialogContent>
            </ResponsiveDialog>

            {error && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {(error as ApiError).message ?? 'No se pudieron cargar las empresas de transporte.'}
                    </AlertDescription>
                </Alert>
            )}

            {isPending && (
                <OfflineOrSkeleton>
                    <div className="flex flex-col gap-2">
                        <Skeleton className="h-10 w-full" />
                        <Skeleton className="h-10 w-full" />
                        <Skeleton className="h-10 w-full" />
                    </div>
                </OfflineOrSkeleton>
            )}

            {!isPending && (!companies || companies.length === 0) && (
                <EmptyState
                    title="Todavía no hay empresas de transporte"
                    description="Registra las empresas que apoyan tus rutas."
                />
            )}

            {!!companies?.length && (
                <RecordCardList>
                    {companies.map((company) => (
                        <RecordCard
                            key={company.id}
                            title={company.name}
                            subtitle={
                                <span className="font-mono text-xs">
                                    {company.typeDocument} {company.numberDocument}
                                </span>
                            }
                            badge={renderCompanyStatus(company)}
                            fields={[
                                { label: 'Ciudad', value: company.city },
                                { label: 'Correo', value: company.emails[0]?.email ?? '—' },
                                { label: 'Teléfono', value: company.phones[0]?.phone ?? '—' },
                            ]}
                            actions={renderCompanyActions(company)}
                        />
                    ))}
                </RecordCardList>
            )}

            {!!companies?.length && (
                <DesktopOnly className="rounded-lg border border-border">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Acciones</TableHead>
                                <TableHead>Nombre</TableHead>
                                <TableHead>Documento</TableHead>
                                <TableHead>Ciudad</TableHead>
                                <TableHead>Contacto</TableHead>
                                <TableHead>Estado</TableHead>
                            </TableRow>
                        </TableHeader>
                        <MotionTableBody variants={rowStagger} initial="hidden" animate="visible">
                            {companies.map((company) => (
                                <MotionTableRow variants={rowFade} key={company.id}>
                                    <TableCell>{renderCompanyActions(company)}</TableCell>
                                    <TableCell>
                                        <TruncatedText value={company.name} width="max-w-48" />
                                    </TableCell>
                                    <TableCell>
                                        <TruncatedText
                                            value={`${company.typeDocument} ${company.numberDocument}`}
                                            width="max-w-40"
                                            className="font-mono text-xs text-muted-foreground"
                                        />
                                    </TableCell>
                                    <TableCell>
                                        <TruncatedText
                                            value={company.city}
                                            width="max-w-32"
                                            className="text-muted-foreground"
                                        />
                                    </TableCell>
                                    <TableCell>
                                        <TruncatedText
                                            value={`${company.emails[0]?.email ?? '—'}${
                                                company.phones[0]?.phone ? ` · ${company.phones[0].phone}` : ''
                                            }`}
                                            width="max-w-56"
                                            className="text-muted-foreground"
                                        />
                                    </TableCell>
                                    <TableCell>{renderCompanyStatus(company)}</TableCell>
                                </MotionTableRow>
                            ))}
                        </MotionTableBody>
                    </Table>
                </DesktopOnly>
            )}

            <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>¿Eliminar {deleteTarget?.name}?</AlertDialogTitle>
                        <AlertDialogDescription>Esta acción no se puede deshacer.</AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancelar</AlertDialogCancel>
                        <AlertDialogAction
                            disabled={remove.isPending}
                            onClick={() => deleteTarget && remove.mutate(deleteTarget.id)}
                        >
                            {remove.isPending ? 'Eliminando…' : 'Eliminar'}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </AppLayout>
    );
}
