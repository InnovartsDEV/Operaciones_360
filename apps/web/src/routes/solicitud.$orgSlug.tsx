import { createFileRoute } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import type { CreateWasteRequest, WasteRequest, WasteRequestDocument } from '@repo/shared';
import { AlertCircle } from 'lucide-react';
import { apiClient } from '../lib/api-client';
import { Alert, AlertDescription } from '../components/ui/alert';
import { Skeleton } from '../components/ui/skeleton';
import { WasteRequestWizard } from '../components/waste-request-wizard/WasteRequestWizard';
import type { Catalogs } from '../components/waste-request-wizard/types';

export const Route = createFileRoute('/solicitud/$orgSlug')({
    component: PublicWasteRequestPage,
});

type OrganizationInfo = { name: string; slug: string };

function PublicWasteRequestPage() {
    const { orgSlug } = Route.useParams();
    const base = `/api/public/waste-requests/${orgSlug}`;

    const organization = useQuery({
        queryKey: ['public-organization', orgSlug],
        queryFn: () => apiClient.get<OrganizationInfo>(base),
        retry: false,
    });
    const catalogs = useQuery({
        queryKey: ['public-catalogs', orgSlug],
        queryFn: () => apiClient.get<Catalogs>(`${base}/catalogs`),
        enabled: organization.isSuccess,
    });

    return (
        <div className="flex min-h-svh flex-col items-center bg-background px-4 py-8 sm:py-12">
            <div className="flex w-full max-w-xl flex-col gap-6">
                <div className="flex flex-col items-center gap-2 text-center">
                    <img src="/Logo.png" alt="OPERATIONS 360" className="h-16 w-auto object-contain" />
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

                {organization.isSuccess && !catalogs.data && <Skeleton className="h-96 w-full" />}

                {organization.isSuccess && catalogs.data && (
                    <WasteRequestWizard
                        chrome="standalone"
                        catalogs={catalogs.data}
                        onDone={() => {}}
                        onCreate={(dto: CreateWasteRequest) => apiClient.post<WasteRequest>(base, dto)}
                        onUploadDocument={(wasteRequestId, documentKind, file) => {
                            const formData = new FormData();
                            formData.append('documentKind', documentKind);
                            formData.append('file', file);
                            return apiClient.postForm<WasteRequestDocument>(
                                `${base}/${wasteRequestId}/documents`,
                                formData,
                            );
                        }}
                    />
                )}
            </div>
        </div>
    );
}
