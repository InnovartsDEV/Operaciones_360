import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
    clientContactEmail,
    NIT_DOCUMENT_TYPE_CODE,
    type Client,
    type CreateWasteRequest,
    type WasteRequest,
    type WasteRequestDocument,
    type WasteRequestDraftCreated,
    type WasteRequestPrecheckResult,
    type WasteTypeCatalog,
} from '@repo/shared';
import { apiClient } from '../../../../lib/api-client';
import { useHasModule } from '../../../../lib/permissions';
import { useWasteRequestCatalogs } from '../../../../lib/waste-request-catalogs';
import { useDebouncedValue } from '../../../../hooks/use-debounced-value';
import { WasteRequestWizard } from './wizard/WasteRequestWizard';
import type { WizardTransport } from './wizard/types';
import { Skeleton } from '../../../../components/ui/skeleton';
import { Badge } from '../../../../components/ui/badge';
import { Button } from '../../../../components/ui/button';
import { SearchInput } from '../../../../components/search-input';
import { Label } from '../../../../components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../../../components/ui/card';
import { wasteRequestsQueryKey } from '../../../../lib/order-query-keys';

type ClientsResponse = { items: Client[]; total: number };

export function WasteRequestForm({
    onDone,
    chrome = 'dialog',
    doneLabel,
}: {
    onDone: () => void;
    chrome?: 'dialog' | 'standalone';
    doneLabel?: string;
}) {
    const { data: catalogs } = useWasteRequestCatalogs();
    const [client, setClient] = useState<Client | null>(null);

    if (!catalogs) {
        return <Skeleton className="h-96 w-full" />;
    }

    if (!client) {
        return <ClientStep chrome={chrome} onSelect={setClient} />;
    }

    const nit = catalogs.documentType.find((p) => p.code === NIT_DOCUMENT_TYPE_CODE);

    return (
        <div className="flex flex-col gap-4">
            <SelectedClient client={client} onChange={() => setClient(null)} />
            <ClientWizard
                key={client.id}
                client={client}
                catalogs={catalogs}
                chrome={chrome}
                doneLabel={doneLabel}
                onDone={onDone}
                initialValues={{
                    requesterDocumentTypeId: nit?.id ?? '',
                    requesterDocumentNumber: client.documentNumber ?? client.document,
                    requesterName: client.name,
                    requesterEmail: clientContactEmail(client) ?? '',
                    requesterPhone: client.phone ?? '',
                    legalRepresentative: client.legalRepresentative ?? '',
                    legalRepresentativeDocument: client.legalRepresentativeDocument ?? '',
                    legalRepresentativeDocumentPlace: client.legalRepresentativeDocumentPlace ?? '',
                }}
            />
        </div>
    );
}

function ClientWizard({
    client,
    catalogs,
    chrome,
    doneLabel,
    onDone,
    initialValues,
}: {
    client: Client;
    catalogs: NonNullable<ReturnType<typeof useWasteRequestCatalogs>['data']>;
    chrome: 'dialog' | 'standalone';
    doneLabel?: string;
    onDone: () => void;
    initialValues: Partial<CreateWasteRequest>;
}) {
    const queryClient = useQueryClient();

    const transport: WizardTransport = useMemo(
        () => ({
            onPrecheck: () =>
                apiClient.post<WasteRequestPrecheckResult>('/api/orders/precheck', {
                    clientId: client.id,
                }),
            onCatalogByWasteType: (wasteTypeId: string) =>
                apiClient.get<WasteTypeCatalog>(
                    `/api/orders/catalogs/by-waste-type?wasteTypeId=${encodeURIComponent(
                        wasteTypeId,
                    )}&clientId=${encodeURIComponent(client.id)}`,
                ),
            generatorsPath: `/api/clients/${client.id}/generators`,
            onCreateDraft: () =>
                apiClient.post<WasteRequestDraftCreated>('/api/orders/drafts', {
                    clientId: client.id,
                }),
            onUploadDraftDocument: (draftId, documentKind, file) => {
                const formData = new FormData();
                formData.append('documentKind', documentKind);
                formData.append('file', file);
                return apiClient.postForm<WasteRequestDocument>(
                    `/api/orders/drafts/${draftId}/documents`,
                    formData,
                );
            },
            onDeleteDraftDocument: (draftId, documentId) =>
                apiClient.delete<void>(`/api/orders/drafts/${draftId}/documents/${documentId}`),
            onSubmit: async (dto: CreateWasteRequest, opts) => {
                const result = opts.draftId
                    ? await apiClient.post<WasteRequest>(
                          `/api/orders/drafts/${opts.draftId}/submit`,
                          dto,
                      )
                    : await apiClient.post<WasteRequest>('/api/orders', {
                          ...dto,
                          clientId: client.id,
                      });
                void queryClient.invalidateQueries({ queryKey: wasteRequestsQueryKey });
                return result;
            },
        }),
        [queryClient, client.id],
    );
    const wasteEnabled = useHasModule('WASTE');
    const weighingEnabled = useHasModule('WEIGHING');

    return (
        <WasteRequestWizard
            wasteEnabled={wasteEnabled}
            weighingEnabled={weighingEnabled}
            chrome={chrome}
            catalogs={catalogs}
            onDone={onDone}
            transport={transport}
            doneLabel={doneLabel}
            initialValues={initialValues}
            subjectKey={client.id}
            fleet={{
                basePath: `/api/clients/${client.id}/fleet`,
                catalogsPath: '/api/orders/catalogs',
            }}
        />
    );
}

function SelectedClient({ client, onChange }: { client: Client; onChange: () => void }) {
    return (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border px-3 py-2 text-sm">
            <span className="flex min-w-0 flex-wrap items-center gap-2">
                <span className="truncate font-medium text-foreground">{client.name}</span>
                <span className="font-mono text-xs text-muted-foreground">
                    {client.documentNumber ?? client.document}
                </span>
                <SiesaBadge verified={client.siesaVerified} />
            </span>
            <Button type="button" variant="ghost" size="sm" onClick={onChange}>
                Cambiar cliente
            </Button>
        </div>
    );
}

function SiesaBadge({ verified }: { verified: boolean }) {
    return (
        <Badge variant={verified ? 'secondary' : 'outline'}>
            {verified ? 'Verificado SIESA' : 'No verificado en SIESA'}
        </Badge>
    );
}

function ClientStep({
    chrome,
    onSelect,
}: {
    chrome: 'dialog' | 'standalone';
    onSelect: (client: Client) => void;
}) {
    const [search, setSearch] = useState('');
    const debouncedSearch = useDebouncedValue(search.trim(), 300);
    const { data, isFetching } = useQuery({
        queryKey: ['waste-request-client-picker', debouncedSearch] as const,
        queryFn: () =>
            apiClient.get<ClientsResponse>(
                `/api/clients?status=active&limit=20&search=${encodeURIComponent(debouncedSearch)}`,
            ),
        enabled: debouncedSearch.length > 0,
    });
    const clients = data?.items ?? [];

    const body = (
        <div className="grid gap-2">
            <Label htmlFor="wr-client-search">Cliente</Label>
            <SearchInput
                id="wr-client-search"
                placeholder="Buscar por nombre, código o documento…"
                autoComplete="off"
                autoFocus
                value={search}
                onValueChange={setSearch}
                aria-label="Buscar cliente"
            />
            {debouncedSearch.length === 0 && (
                <p className="text-sm text-muted-foreground">
                    Busca por nombre, código o documento para comenzar.
                </p>
            )}
            {debouncedSearch.length > 0 && (
                <div className="max-h-[26rem] overflow-y-auto" aria-live="polite">
                    {isFetching && clients.length === 0 && (
                        <p className="p-3 text-sm text-muted-foreground">Buscando…</p>
                    )}
                    {!isFetching && clients.length === 0 && (
                        <p className="p-3 text-sm text-muted-foreground">
                            Sin resultados. Crea el cliente en Clientes si aún no existe.
                        </p>
                    )}
                    {clients.length > 0 && (
                        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                            {clients.map((client) => (
                                <button
                                    key={client.id}
                                    type="button"
                                    className="flex w-full items-center justify-between gap-3 rounded-lg border border-border bg-card px-3 py-2 text-left text-sm transition-colors hover:bg-accent focus-visible:bg-accent focus-visible:outline-none"
                                    onClick={() => onSelect(client)}
                                >
                                    <span className="flex min-w-0 flex-col">
                                        <span className="truncate text-foreground">{client.name}</span>
                                        <span className="font-mono text-xs text-muted-foreground">
                                            {client.documentNumber ?? client.document}
                                        </span>
                                    </span>
                                    <SiesaBadge verified={client.siesaVerified} />
                                </button>
                            ))}
                        </div>
                    )}
                </div>
            )}
        </div>
    );

    if (chrome === 'dialog') return body;

    return (
        <Card>
            <CardHeader>
                <CardTitle>Selecciona el cliente</CardTitle>
                <CardDescription>
                    La solicitud se registra a nombre de un cliente existente. Si el cliente no está
                    verificado en SIESA, el asistente pedirá los documentos de soporte.
                </CardDescription>
            </CardHeader>
            <CardContent>{body}</CardContent>
        </Card>
    );
}
