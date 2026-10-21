import { useMemo } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import {
    NIT_DOCUMENT_TYPE_CODE,
    type CreateWasteRequest,
    type OrganizationBranding,
    type PortalClientProfile,
    type WasteRequest,
    type WasteRequestDocument,
    type WasteRequestDraftCreated,
    type WasteRequestPrecheckResult,
    type WasteTypeCatalog,
} from '@repo/shared';
import { AlertCircle } from 'lucide-react';
import { apiClient } from '../lib/api-client';
import { useApplyBrandingValue } from '../lib/org-branding';
import { Alert, AlertDescription } from '../components/ui/alert';
import { Skeleton } from '../components/ui/skeleton';
import { WasteRequestWizard } from '../components/waste-request-wizard/WasteRequestWizard';
import type { Catalogs, WizardTransport } from '../components/waste-request-wizard/types';

export const Route = createFileRoute('/solicitud/$orgSlug')({
    component: PublicWasteRequestPage,
});

type OrganizationInfo = {
    name: string;
    slug: string;
    branding?: OrganizationBranding | null;
};

function PublicWasteRequestPage() {
    const { orgSlug } = Route.useParams();
    const base = `/api/public/waste-requests/${orgSlug}`;

    const organization = useQuery({
        queryKey: ['public-organization', orgSlug],
        queryFn: () => apiClient.get<OrganizationInfo>(base),
        retry: false,
    });
    useApplyBrandingValue(organization.data?.branding);

    const catalogs = useQuery({
        queryKey: ['public-catalogs', orgSlug],
        queryFn: () => apiClient.get<Catalogs>(`${base}/catalogs`),
        enabled: organization.isSuccess,
    });

    const profile = useQuery({
        queryKey: ['public-portal-profile', orgSlug],
        queryFn: () => apiClient.get<PortalClientProfile | null>(`${base}/me`),
        enabled: organization.isSuccess,
        retry: false,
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
            onPrecheck: (documentNumber: string) =>
                apiClient.post<WasteRequestPrecheckResult>(`${base}/precheck`, {
                    documentNumber,
                }),
            onCatalogByWasteType: (wasteTypeId: string, documentNumber: string) =>
                apiClient.get<WasteTypeCatalog>(
                    `${base}/catalogs/by-waste-type?wasteTypeId=${encodeURIComponent(
                        wasteTypeId,
                    )}&documentNumber=${encodeURIComponent(documentNumber)}`,
                ),
            onCreateDraft: (documentNumber: string) =>
                apiClient.post<WasteRequestDraftCreated>(`${base}/drafts`, {
                    documentNumber,
                }),
            onUploadDraftDocument: (draftId, documentKind, file, token) => {
                const formData = new FormData();
                formData.append('documentKind', documentKind);
                formData.append('file', file);
                return apiClient.postForm<WasteRequestDocument>(
                    `${base}/drafts/${draftId}/documents`,
                    formData,
                    { 'X-Draft-Token': token },
                );
            },
            onSubmit: (dto: CreateWasteRequest, opts) => {
                if (opts.draftId) {
                    return apiClient.post<WasteRequest>(
                        `${base}/drafts/${opts.draftId}/submit`,
                        dto,
                        opts.token ? { 'X-Draft-Token': opts.token } : undefined,
                    );
                }
                return apiClient.post<WasteRequest>(base, dto);
            },
        }),
        [base],
    );

    return (
        <div className="flex min-h-svh flex-col items-center bg-background px-4 py-8 sm:py-12">
            <div className="flex w-full max-w-xl flex-col gap-6 md:max-w-3xl lg:max-w-4xl">
                <div className="flex flex-col items-center gap-2 text-center">
                    <img
                        src={organization.data?.branding?.logoUrl || '/Logo.webp'}
                        alt={organization.data?.name ?? 'OPERATIONS 360'}
                        className="h-16 w-auto object-contain"
                    />
                    {organization.data && (
                        <p className="text-sm text-muted-foreground">{organization.data.name}</p>
                    )}
                </div>

                {organization.isPending && <Skeleton className="h-64 w-full" />}

                {organization.isError && (
                    <Alert variant="destructive">
                        <AlertCircle />
                        <AlertDescription>
                            No encontramos esta organización. Verifica el enlace que te compartieron.
                        </AlertDescription>
                    </Alert>
                )}

                {organization.isSuccess && (!catalogs.data || profile.isPending) && (
                    <Skeleton className="h-96 w-full" />
                )}

                {organization.isSuccess && catalogs.data && !profile.isPending && (
                    <WasteRequestWizard
                        chrome="standalone"
                        catalogs={catalogs.data}
                        onDone={() => {}}
                        transport={transport}
                        showPricing={false}
                        initialValues={initialValues}
                        hidePrecheckNotices={!!initialValues}
                        wasteTypeOrgSlug={orgSlug}
                    />
                )}
            </div>
        </div>
    );
}
