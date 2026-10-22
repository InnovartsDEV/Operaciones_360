import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
    CUANDO,
    isSupportDocument,
    type Cuando,
    type Parameter,
    type WasteRequestDocument,
} from '@repo/shared';
import {
    AlertTriangle,
    Download,
    FileCheck2,
    FileSignature,
    FileText,
    FileUp,
    Paperclip,
    Receipt,
    Trash2,
    UserRound,
    type LucideIcon,
} from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../lib/api-client';
import { useWasteRequestCatalogs } from '../lib/waste-request-catalogs';
import { cn } from '@/lib/utils';

const QUOTE_DOCUMENT_CODE = 'COTIZACION';
const INTAKE_ACCEPT = '.pdf,.jpg,.jpeg,.png';
const QUOTE_ACCEPT = '.pdf,.jpg,.jpeg,.png,.doc,.docx,.xls,.xlsx';

function isIntakeDocument(parameter: Parameter) {
    return (
        parameter.code !== QUOTE_DOCUMENT_CODE &&
        !isSupportDocument(parameter.attributes) &&
        (parameter.attributes as { requiredAtIntake?: boolean }).requiredAtIntake !== false
    );
}

function cuandoOf(parameter: Parameter): Cuando | undefined {
    return (parameter.attributes as { cuando?: Cuando }).cuando;
}

const CLIENT_INTAKE_CUANDO: Cuando[] = [
    CUANDO.SOLICITUD_OBLIGATORIO,
    CUANDO.SOLICITUD_OPCIONAL,
    CUANDO.AMBOS_OPCIONAL,
];
const QUOTE_OPTIONAL_CUANDO: Cuando[] = [CUANDO.COTIZACION_OPCIONAL, CUANDO.AMBOS_OPCIONAL];

function isClientIntakeDocument(parameter: Parameter) {
    if (parameter.code === QUOTE_DOCUMENT_CODE) return false;
    const cuando = cuandoOf(parameter);
    return cuando ? CLIENT_INTAKE_CUANDO.includes(cuando) : isIntakeDocument(parameter);
}

function isQuoteOptionalDocument(parameter: Parameter) {
    if (parameter.code === QUOTE_DOCUMENT_CODE) return false;
    const cuando = cuandoOf(parameter);
    return cuando
        ? QUOTE_OPTIONAL_CUANDO.includes(cuando)
        : (parameter.attributes as { visibleInQuote?: boolean }).visibleInQuote === true;
}

function itemMaxFiles(item: Parameter) {
    const raw = item.attributes.maxFiles;
    return Number.isInteger(raw) && (raw as number) > 0 ? (raw as number) : 1;
}

const documentDate = new Intl.DateTimeFormat('es-CO', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
});
const documentTime = new Intl.DateTimeFormat('es-CO', {
    hour: '2-digit',
    minute: '2-digit',
});

function DocumentGroup({
    title,
    description,
    icon: Icon,
    tone,
    count,
    countNoun = 'documento',
    action,
    children,
}: {
    title: string;
    description: string;
    icon: LucideIcon;
    tone: 'client' | 'quote' | 'support' | 'pending' | 'signable';
    count: number;
    countNoun?: string;
    action?: React.ReactNode;
    children: React.ReactNode;
}) {
    const toneClass = {
        client: 'border-sky-500/25 bg-sky-500/8',
        quote: 'border-violet-500/25 bg-violet-500/8',
        support: 'border-zinc-400/25 bg-muted/40',
        pending: 'border-amber-500/30 bg-amber-500/8',
        signable: 'border-emerald-500/25 bg-emerald-500/8',
    }[tone];
    const iconClass = {
        client: 'bg-sky-500/15 text-sky-600 dark:text-sky-400',
        quote: 'bg-violet-500/15 text-violet-600 dark:text-violet-400',
        support: 'bg-zinc-500/15 text-zinc-600 dark:text-zinc-400',
        pending: 'bg-amber-500/15 text-amber-600 dark:text-amber-400',
        signable: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
    }[tone];

    return (
        <section className="overflow-hidden rounded-xl border border-border">
            <header className={cn('flex flex-wrap items-center gap-3 border-b px-4 py-3', toneClass)}>
                <div className={cn('flex size-9 shrink-0 items-center justify-center rounded-lg', iconClass)}>
                    <Icon className="size-4.5" />
                </div>
                <div className="min-w-0 flex-1">
                    <h4 className="text-sm font-semibold text-foreground">{title}</h4>
                    <p className="text-xs text-muted-foreground">{description}</p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                    {action}
                    <span className="rounded-full border border-border/60 bg-background/70 px-2 py-0.5 text-xs font-medium text-muted-foreground">
                        {count} {count === 1 ? countNoun : `${countNoun}s`}
                    </span>
                </div>
            </header>
            <div className="flex flex-col divide-y divide-border">{children}</div>
        </section>
    );
}

function UploadedRow({
    document,
    kindLabel,
    wasteRequestId,
    canManage,
    isRemoving,
    onView,
    onRemove,
}: {
    document: WasteRequestDocument;
    kindLabel?: string;
    wasteRequestId: string;
    canManage: boolean;
    isRemoving: boolean;
    onView: () => void;
    onRemove: () => void;
}) {
    const uploadedAt = new Date(document.uploadedAt);

    return (
        <div className="flex items-center gap-3 px-4 py-2.5">
            <FileText className="size-4 shrink-0 text-muted-foreground" />
            <button
                type="button"
                onClick={onView}
                className="group flex min-w-0 flex-1 flex-col text-left"
                title={document.originalName}
            >
                <span className="truncate text-sm text-foreground group-hover:underline">
                    {document.originalName}
                </span>
                {kindLabel && (
                    <span className="truncate text-xs text-muted-foreground">{kindLabel}</span>
                )}
            </button>
            <span className="hidden shrink-0 text-xs text-muted-foreground sm:inline">
                {documentDate.format(uploadedAt)} · {documentTime.format(uploadedAt)}
            </span>
            <a
                href={`${import.meta.env.VITE_API_URL}/api/waste-requests/${wasteRequestId}/documents/${document.id}`}
                target="_blank"
                rel="noreferrer"
                className="shrink-0 text-muted-foreground hover:text-foreground"
                title="Descargar"
            >
                <Download className="size-4" />
            </a>
            {canManage && (
                <button
                    type="button"
                    disabled={isRemoving}
                    onClick={onRemove}
                    className="shrink-0 text-muted-foreground hover:text-destructive disabled:cursor-not-allowed disabled:opacity-50"
                    title="Eliminar"
                >
                    <Trash2 className="size-4" />
                </button>
            )}
        </div>
    );
}

function PendingRow({
    label,
    canManage,
    isPending,
    onSelectFile,
}: {
    label: string;
    canManage: boolean;
    isPending: boolean;
    onSelectFile: (file: File) => void;
}) {
    return (
        <div className="flex items-center gap-3 px-4 py-2.5">
            <FileUp className="size-4 shrink-0 text-muted-foreground" />
            <span className="min-w-0 flex-1 truncate text-sm text-muted-foreground">{label}</span>
            {canManage ? (
                <label
                    className={cn(
                        'shrink-0 text-sm font-medium text-primary underline-offset-2 hover:underline',
                        isPending ? 'cursor-not-allowed opacity-50' : 'cursor-pointer',
                    )}
                >
                    {isPending ? 'Cargando…' : 'Cargar'}
                    <input
                        type="file"
                        accept={INTAKE_ACCEPT}
                        className="hidden"
                        disabled={isPending}
                        onChange={(e) => {
                            const file = e.target.files?.[0];
                            e.target.value = '';
                            if (file) onSelectFile(file);
                        }}
                    />
                </label>
            ) : (
                <span className="shrink-0 text-xs text-muted-foreground">Pendiente</span>
            )}
        </div>
    );
}

function CatalogItemSection({
    item,
    tag,
    maxFiles,
    accept,
    canManage,
    isPending,
    documentCount,
    onSelectFile,
    children,
}: {
    item: Parameter;
    tag?: string;
    maxFiles: number;
    accept: string;
    canManage: boolean;
    isPending: boolean;
    documentCount: number;
    onSelectFile: (file: File) => void;
    children: React.ReactNode;
}) {
    const reachedMax = documentCount >= maxFiles;
    const templateUrl =
        typeof item.attributes.url === 'string' && item.attributes.url ? item.attributes.url : null;
    return (
        <div className="flex flex-col">
            <div className="flex items-center gap-3 bg-muted/20 px-4 py-2">
                <span className="min-w-0 flex-1 truncate text-xs font-medium text-muted-foreground">
                    {item.name}
                </span>
                {tag && (
                    <span
                        className={cn(
                            'shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-medium',
                            tag === 'Obligatorio'
                                ? 'border-destructive/30 bg-destructive/10 text-destructive'
                                : 'border-border/60 bg-background/70 text-muted-foreground',
                        )}
                    >
                        {tag}
                    </span>
                )}
                {templateUrl && (
                    <a
                        href={templateUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
                    >
                        <Download className="size-3" />
                        Descargar plantilla
                    </a>
                )}
                {canManage &&
                    (reachedMax ? (
                        <span className="shrink-0 text-xs text-muted-foreground">Máximo {maxFiles}</span>
                    ) : (
                        <label
                            className={cn(
                                'shrink-0 text-xs font-medium text-primary underline-offset-2 hover:underline',
                                isPending ? 'cursor-not-allowed opacity-50' : 'cursor-pointer',
                            )}
                        >
                            {isPending ? 'Cargando…' : 'Cargar archivo'}
                            <input
                                type="file"
                                accept={accept}
                                className="hidden"
                                disabled={isPending}
                                onChange={(e) => {
                                    const file = e.target.files?.[0];
                                    e.target.value = '';
                                    if (file) onSelectFile(file);
                                }}
                            />
                        </label>
                    ))}
            </div>
            {documentCount > 0 ? (
                children
            ) : (
                <p className="px-4 py-2 text-xs text-muted-foreground">Sin documentos cargados.</p>
            )}
        </div>
    );
}

export function WasteRequestDocumentsPanel({
    wasteRequestId,
    clientSiesaVerified,
    canManage,
    canUploadQuote,
    onView,
}: {
    wasteRequestId: string;
    clientSiesaVerified: boolean;
    canManage: boolean;
    canUploadQuote: boolean;
    onView: (document: WasteRequestDocument) => void;
}) {
    const queryClient = useQueryClient();
    const documentsQueryKey = ['waste-request-documents', wasteRequestId];
    const [pendingKind, setPendingKind] = useState<string | null>(null);
    const [removingId, setRemovingId] = useState<string | null>(null);

    const { data: documents } = useQuery({
        queryKey: documentsQueryKey,
        queryFn: () =>
            apiClient.get<WasteRequestDocument[]>(`/api/waste-requests/${wasteRequestId}/documents`),
    });

    const { data: catalogs } = useWasteRequestCatalogs();
    const catalogItems = catalogs?.requiredDocument ?? [];
    const quoteRequiredItems = catalogs?.requiredQuoteDocument ?? [];
    const signableItems = catalogs?.signableDocument ?? [];
    const nameByCode = (code: string) =>
        catalogItems.find((p) => p.code === code)?.name ??
        quoteRequiredItems.find((p) => p.code === code)?.name ??
        signableItems.find((p) => p.code === code)?.name ??
        code;

    const quoteMaxFilesRaw = catalogItems.find((p) => p.code === QUOTE_DOCUMENT_CODE)?.attributes
        .maxFiles;
    const quoteMaxFiles =
        Number.isInteger(quoteMaxFilesRaw) && (quoteMaxFilesRaw as number) > 0
            ? (quoteMaxFilesRaw as number)
            : 1;

    const upload = useMutation({
        mutationFn: ({ documentKind, file }: { documentKind: string; file: File }) => {
            const formData = new FormData();
            formData.append('documentKind', documentKind);
            formData.append('file', file);
            return apiClient.postForm<WasteRequestDocument>(
                `/api/waste-requests/${wasteRequestId}/documents`,
                formData,
            );
        },
        onMutate: ({ documentKind }) => setPendingKind(documentKind),
        onSuccess: async () => {
            await queryClient.invalidateQueries({ queryKey: documentsQueryKey });
            toast.success('Documento cargado.');
        },
        onError: (error) =>
            toast.error((error as ApiError).message ?? 'No se pudo cargar el documento.'),
        onSettled: () => setPendingKind(null),
    });

    const removeDocument = useMutation({
        mutationFn: (documentId: string) =>
            apiClient.delete(`/api/waste-requests/${wasteRequestId}/documents/${documentId}`),
        onMutate: (documentId) => setRemovingId(documentId),
        onSuccess: async () => {
            await queryClient.invalidateQueries({ queryKey: documentsQueryKey });
            toast.success('Documento eliminado.');
        },
        onError: (error) =>
            toast.error((error as ApiError).message ?? 'No se pudo eliminar el documento.'),
        onSettled: () => setRemovingId(null),
    });

    const intakeItems = catalogItems.filter(isIntakeDocument);
    const clientIntakeCodes = new Set(catalogItems.filter(isClientIntakeDocument).map((p) => p.code));
    const quoteOptionalItems = catalogItems.filter(isQuoteOptionalDocument);
    const quoteProvidedItems = [...quoteRequiredItems, ...quoteOptionalItems];
    const quoteProvidedCodes = new Set(quoteProvidedItems.map((p) => p.code));
    const supportCodes = new Set(
        catalogItems
            .filter(
                (p) =>
                    p.code !== QUOTE_DOCUMENT_CODE &&
                    !clientIntakeCodes.has(p.code) &&
                    !quoteProvidedCodes.has(p.code),
            )
            .map((p) => p.code),
    );
    const signableCodes = new Set(signableItems.map((p) => p.code));
    const catalogCodes = new Set([
        ...catalogItems.map((p) => p.code),
        ...quoteRequiredItems.map((p) => p.code),
        ...signableItems.map((p) => p.code),
    ]);

    const all = documents ?? [];
    const quoteDocuments = all.filter((d) => d.documentKind === QUOTE_DOCUMENT_CODE);
    const quoteIssuedAt = quoteDocuments.reduce<number | null>((earliest, d) => {
        const at = new Date(d.uploadedAt).getTime();
        return earliest === null || at < earliest ? at : earliest;
    }, null);
    const providedDuringQuote = (d: WasteRequestDocument) => {
        if (!quoteProvidedCodes.has(d.documentKind)) return false;
        if (!clientIntakeCodes.has(d.documentKind)) return true;
        return quoteIssuedAt !== null && new Date(d.uploadedAt).getTime() > quoteIssuedAt;
    };
    const quoteProvidedDocuments = all.filter(providedDuringQuote);
    const clientDocuments = all.filter(
        (d) => clientIntakeCodes.has(d.documentKind) && !providedDuringQuote(d),
    );
    const supportDocuments = all.filter((d) => supportCodes.has(d.documentKind));
    const signableDocuments = all.filter((d) => signableCodes.has(d.documentKind));
    const otherDocuments = all.filter((d) => !catalogCodes.has(d.documentKind));
    const quoteRequiredCodes = new Set(quoteRequiredItems.map((p) => p.code));

    const uploadedCodes = new Set(all.map((d) => d.documentKind));
    const requiredItems =
        !clientSiesaVerified
            ? intakeItems
            : intakeItems.filter((p) => p.code === 'RUT');
    const pendingItems = requiredItems.filter((p) => !uploadedCodes.has(p.code));

    const renderUploaded = (items: WasteRequestDocument[], showKind = true) =>
        items.map((document) => (
            <UploadedRow
                key={document.id}
                document={document}
                kindLabel={showKind ? nameByCode(document.documentKind) : undefined}
                wasteRequestId={wasteRequestId}
                canManage={canManage}
                isRemoving={removingId === document.id}
                onView={() => onView(document)}
                onRemove={() => removeDocument.mutate(document.id)}
            />
        ));

    const quoteReachedMax = quoteDocuments.length >= quoteMaxFiles;

    const renderItemSection = (
        item: Parameter,
        options: { maxFiles: number; accept: string; tag?: string },
        pool: WasteRequestDocument[] = all,
    ) => {
        const itemDocuments = pool.filter((d) => d.documentKind === item.code);
        return (
            <CatalogItemSection
                key={item.id}
                item={item}
                tag={options.tag}
                maxFiles={options.maxFiles}
                accept={options.accept}
                canManage={canManage}
                isPending={pendingKind === item.code}
                documentCount={itemDocuments.length}
                onSelectFile={(file) => upload.mutate({ documentKind: item.code, file })}
            >
                {renderUploaded(itemDocuments, false)}
            </CatalogItemSection>
        );
    };

    return (
        <div className="flex flex-col gap-3">
            {pendingItems.length > 0 && (
                <DocumentGroup
                    title="Pendientes por cargar"
                    description="Requeridos para continuar con la solicitud."
                    icon={AlertTriangle}
                    tone="pending"
                    count={pendingItems.length}
                    countNoun="pendiente"
                >
                    {pendingItems.map((item) => (
                        <PendingRow
                            key={item.id}
                            label={item.name}
                            canManage={canManage}
                            isPending={pendingKind === item.code}
                            onSelectFile={(file) => upload.mutate({ documentKind: item.code, file })}
                        />
                    ))}
                </DocumentGroup>
            )}

            <DocumentGroup
                title="Documentos del cliente"
                description="Archivos cargados por el cliente al crear la solicitud."
                icon={UserRound}
                tone="client"
                count={clientDocuments.length}
            >
                {clientDocuments.length > 0 ? (
                    renderUploaded(clientDocuments)
                ) : (
                    <p className="px-4 py-3 text-sm text-muted-foreground">
                        El cliente no ha aportado documentos.
                    </p>
                )}
            </DocumentGroup>

            {(quoteDocuments.length > 0 || canUploadQuote) && (
                <DocumentGroup
                    title="Documentos de cotización"
                    description="Archivos adjuntos por el proveedor en el proceso de cotización."
                    icon={Receipt}
                    tone="quote"
                    count={quoteDocuments.length}
                    action={
                        canUploadQuote &&
                        (quoteReachedMax ? (
                            <span className="text-xs text-muted-foreground">
                                Máximo {quoteMaxFiles}
                            </span>
                        ) : (
                            <label
                                className={cn(
                                    'text-sm font-medium text-primary underline-offset-2 hover:underline',
                                    pendingKind === QUOTE_DOCUMENT_CODE
                                        ? 'cursor-not-allowed opacity-50'
                                        : 'cursor-pointer',
                                )}
                            >
                                {pendingKind === QUOTE_DOCUMENT_CODE ? 'Cargando…' : 'Cargar archivo'}
                                <input
                                    type="file"
                                    accept={QUOTE_ACCEPT}
                                    className="hidden"
                                    disabled={pendingKind === QUOTE_DOCUMENT_CODE}
                                    onChange={(e) => {
                                        const file = e.target.files?.[0];
                                        e.target.value = '';
                                        if (file)
                                            upload.mutate({
                                                documentKind: QUOTE_DOCUMENT_CODE,
                                                file,
                                            });
                                    }}
                                />
                            </label>
                        ))
                    }
                >
                    {quoteDocuments.length > 0 ? (
                        renderUploaded(quoteDocuments, false)
                    ) : (
                        <p className="px-4 py-3 text-sm text-muted-foreground">
                            Aún no se ha cargado la cotización.
                        </p>
                    )}
                </DocumentGroup>
            )}

            {quoteProvidedItems.length > 0 && (
                <DocumentGroup
                    title="Documentos aportados en la cotización"
                    description="Archivos que el cliente aporta al autorizar la cotización."
                    icon={FileCheck2}
                    tone="client"
                    count={quoteProvidedDocuments.length}
                >
                    {quoteProvidedItems.map((item) =>
                        quoteRequiredCodes.has(item.code)
                            ? renderItemSection(
                                  item,
                                  { maxFiles: itemMaxFiles(item), accept: QUOTE_ACCEPT, tag: 'Obligatorio' },
                                  quoteProvidedDocuments,
                              )
                            : renderItemSection(
                                  item,
                                  { maxFiles: 1, accept: INTAKE_ACCEPT, tag: 'Opcional' },
                                  quoteProvidedDocuments,
                              ),
                    )}
                </DocumentGroup>
            )}

            {signableItems.length > 0 && (
                <DocumentGroup
                    title="Documentos para firmar"
                    description="Contratos u otros documentos que el cliente debe descargar y firmar."
                    icon={FileSignature}
                    tone="signable"
                    count={signableDocuments.length}
                >
                    {signableItems.map((item) =>
                        renderItemSection(item, { maxFiles: itemMaxFiles(item), accept: QUOTE_ACCEPT }),
                    )}
                </DocumentGroup>
            )}

            {supportDocuments.length > 0 && (
                <DocumentGroup
                    title="Documentos de soporte"
                    description="Anexos registrados por el equipo durante la gestión."
                    icon={Paperclip}
                    tone="support"
                    count={supportDocuments.length}
                >
                    {renderUploaded(supportDocuments)}
                </DocumentGroup>
            )}

            {otherDocuments.length > 0 && (
                <DocumentGroup
                    title="Otros documentos"
                    description="Archivos sin tipo configurado en el catálogo."
                    icon={FileText}
                    tone="support"
                    count={otherDocuments.length}
                >
                    {renderUploaded(otherDocuments)}
                </DocumentGroup>
            )}
        </div>
    );
}
