import { useMemo } from 'react';
import { Link, useNavigate, getRouteApi } from '@tanstack/react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { NIT_DOCUMENT_TYPE_CODE, type CreateWasteRequest, type PortalClientProfile, type WasteRequest, type WasteRequestDocument, type WasteRequestDraftCreated, type WasteRequestPrecheckResult, type WasteTypeCatalog } from '@repo/shared';
import { AlertCircle, Building2, ChevronRight } from 'lucide-react';
import { apiClient, ApiError } from '../../../../lib/api-client';
import type { ClientPortalOrganization } from '../../../../lib/portal';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { Skeleton } from '../../../../components/ui/skeleton';
import { WasteRequestWizard } from '../../orders/components/wizard/WasteRequestWizard';
import type { Catalogs, WizardTransport } from '../../orders/components/wizard/types';
import { usePortalTerms } from '../lib/portal-terms';

const routeApi = getRouteApi('/portal/solicitudes/nueva');

export function PortalNewRequestPage() {
    const terms = usePortalTerms();
    const { org } = routeApi.useSearch();
    const { data: organizations, isPending, error } = useQuery({
        queryKey: ['client-portal-organizations'],
        queryFn: () => apiClient.get<ClientPortalOrganization[]>('/api/customer-portal/organizations'),
    });

    const selected =
        organizations?.length === 1
            ? organizations[0]
            : organizations?.find((o) => o.organizationId === org);

    return (
        <div className="mx-auto flex w-full flex-col gap-5">
            <div className="flex flex-col gap-1">
                <h1 className="text-2xl font-semibold text-foreground">Nueva solicitud</h1>
                <p className="text-sm text-muted-foreground">
                    Completa los pasos para solicitar la {terms.pickup} de tus {terms.items}.
                </p>
            </div>

            {error && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {(error as ApiError).message ?? 'No se pudieron cargar tus empresas.'}
                    </AlertDescription>
                </Alert>
            )}

            {isPending && <Skeleton className="h-96 w-full" />}

            {organizations && organizations.length === 0 && (
                <Alert>
                    <AlertCircle />
                    <AlertDescription>
                        Tu cuenta no está asociada a ninguna empresa. Contacta a tu asesor comercial.
                    </AlertDescription>
                </Alert>
            )}

            {organizations && organizations.length > 1 && !selected && (
                <OrganizationChooser organizations={organizations} />
            )}

            {selected && (
                <PortalWizard
                    organizationId={selected.organizationId}
                    weighingEnabled={selected.enabledModules?.includes('WEIGHING') ?? true}
                />
            )}
        </div>
    );
}

function OrganizationChooser({ organizations }: { organizations: ClientPortalOrganization[] }) {
    return (
        <div className="flex flex-col gap-2">
            <p className="text-sm font-medium text-foreground">¿Con qué empresa quieres crear la solicitud?</p>
            <div className="flex flex-col divide-y divide-border overflow-hidden rounded-lg border border-border">
                {organizations.map((organization) => (
                    <Link
                        key={organization.organizationId}
                        to="/portal/solicitudes/nueva"
                        search={{ org: organization.organizationId }}
                        className="flex items-center gap-3 px-4 py-3 text-sm hover:bg-accent focus-visible:bg-accent focus-visible:outline-none"
                    >
                        <Building2 className="size-4 text-muted-foreground" />
                        <span className="flex-1 truncate text-foreground">{organization.organizationName}</span>
                        <ChevronRight className="size-4 text-muted-foreground" />
                    </Link>
                ))}
            </div>
        </div>
    );
}

function PortalWizard({
    organizationId,
    weighingEnabled,
}: {
    organizationId: string;
    weighingEnabled: boolean;
}) {
    const { wasteEnabled } = usePortalTerms(organizationId);
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const base = `/api/customer-portal/organizations/${encodeURIComponent(organizationId)}`;

    const catalogs = useQuery({
        queryKey: ['client-portal-catalogs', organizationId],
        queryFn: () => apiClient.get<Catalogs>(`${base}/catalogs`),
    });

    const profile = useQuery({
        queryKey: ['client-portal-profile', organizationId],
        queryFn: () => apiClient.get<PortalClientProfile>(`${base}/profile`),
        refetchOnWindowFocus: false,
    });

    const initialValues = useMemo<Partial<CreateWasteRequest> | undefined>(() => {
        const client = profile.data;
        if (!client || !catalogs.data) return undefined;
        const nit = catalogs.data.documentType.find((p) => p.code === NIT_DOCUMENT_TYPE_CODE);
        return {
            requesterDocumentTypeId: nit?.id ?? '',
            requesterDocumentNumber: client.documentNumber ?? '',
            requesterName: client.name,
            requesterEmail: client.email ?? '',
            requesterPhone: client.phone ?? '',
        };
    }, [profile.data, catalogs.data]);

    const transport: WizardTransport = useMemo(
        () => ({
            onPrecheck: () => apiClient.post<WasteRequestPrecheckResult>(`${base}/precheck`, {}),
            onCatalogByWasteType: (wasteTypeId: string) =>
                apiClient.get<WasteTypeCatalog>(
                    `${base}/catalogs/by-waste-type?wasteTypeId=${encodeURIComponent(wasteTypeId)}`,
                ),
            generatorsPath: `${base}/generators`,
            onCreateDraft: () => apiClient.post<WasteRequestDraftCreated>(`${base}/drafts`, {}),
            onUploadDraftDocument: (draftId, documentKind, file) => {
                const formData = new FormData();
                formData.append('documentKind', documentKind);
                formData.append('file', file);
                return apiClient.postForm<WasteRequestDocument>(
                    `${base}/drafts/${draftId}/documents`,
                    formData,
                );
            },
            onDeleteDraftDocument: (draftId, documentId) =>
                apiClient.delete<void>(`${base}/drafts/${draftId}/documents/${documentId}`),
            onSubmit: async (dto: CreateWasteRequest, opts) => {
                const result = opts.draftId
                    ? await apiClient.post<WasteRequest>(`${base}/drafts/${opts.draftId}/submit`, dto)
                    : await apiClient.post<WasteRequest>(`${base}/waste-requests`, dto);
                void queryClient.invalidateQueries({ queryKey: ['client-portal-waste-requests'] });
                return result;
            },
        }),
        [base, queryClient],
    );

    const loadError = catalogs.error ?? profile.error;
    if (loadError) {
        return (
            <Alert variant="destructive">
                <AlertCircle />
                <AlertDescription>
                    {(loadError as ApiError).message ?? 'No se pudo preparar el formulario.'}
                </AlertDescription>
            </Alert>
        );
    }

    if (!catalogs.data || !initialValues) {
        return <Skeleton className="h-96 w-full" />;
    }

    return (
        <WasteRequestWizard
            chrome="standalone"
            catalogs={catalogs.data}
            onDone={() => navigate({ to: '/portal' })}
            doneLabel="Ver mis solicitudes"
            transport={transport}
            showPricing={false}
            initialValues={initialValues}
            wasteTypePortalOrgId={organizationId}
            wasteEnabled={wasteEnabled}
            weighingEnabled={weighingEnabled}
            subjectKey={`portal:${organizationId}`}
            fleet={{
                basePath: `/api/customer-portal/organizations/${organizationId}/fleet`,
                catalogsPath: `/api/customer-portal/organizations/${organizationId}/catalogs`,
            }}
        />
    );
}
