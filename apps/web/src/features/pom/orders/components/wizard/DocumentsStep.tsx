import { memo, useRef, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import type { Parameter, WasteRequestDocument } from '@repo/shared';
import { FileUp, FileCheck2, X } from 'lucide-react';
import { toast } from 'sonner';
import { ApiError } from '../../../../../lib/api-client';
import { Badge } from '../../../../../components/ui/badge';
import { Button } from '../../../../../components/ui/button';
import { WizardSection } from './WizardSection';

const ACCEPTED = '.pdf,.jpg,.jpeg,.png';
const MAX_BYTES = 10 * 1024 * 1024;

function formatBytes(bytes: number) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function DocumentRow({
    doc,
    uploaded,
    isPending,
    isDraftReady,
    onSelectFile,
    onRemove,
}: {
    doc: Parameter;
    uploaded: WasteRequestDocument | undefined;
    isPending: boolean;
    isDraftReady: boolean;
    onSelectFile: (file: File) => void;
    onRemove?: () => void;
}) {
    const inputId = `doc-input-${doc.id}`;
    const inputRef = useRef<HTMLInputElement>(null);
    return (
        <div
            className={`flex items-center justify-between gap-3 rounded-lg border p-3 transition-colors ${
                uploaded ? 'border-primary/30 bg-primary/5' : 'border-border'
            }`}
        >
            <div className="flex min-w-0 items-center gap-3">
                <div
                    className={`flex size-9 shrink-0 items-center justify-center rounded-md ${
                        uploaded ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground'
                    }`}
                >
                    {uploaded ? <FileCheck2 className="size-4" /> : <FileUp className="size-4" />}
                </div>
                <div className="flex min-w-0 flex-col gap-0.5">
                    <span className="truncate text-sm font-medium text-foreground">{doc.name}</span>
                    {uploaded ? (
                        <span className="truncate text-xs text-muted-foreground">
                            {uploaded.originalName} · {formatBytes(uploaded.sizeBytes)}
                        </span>
                    ) : (
                        <span className="text-xs text-muted-foreground">PDF, JPG o PNG · máx. 10 MB</span>
                    )}
                </div>
            </div>
            <div className="flex items-center gap-2">
                {uploaded && (
                    <span className="hidden rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary sm:inline">
                        Cargado
                    </span>
                )}
                <button
                    type="button"
                    disabled={!isDraftReady || isPending}
                    onClick={() => inputRef.current?.click()}
                    className="rounded-sm text-sm font-medium text-primary underline-offset-2 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
                >
                    {isPending ? 'Cargando…' : uploaded ? 'Reemplazar' : 'Cargar'}
                </button>
                <input
                    id={inputId}
                    ref={inputRef}
                    type="file"
                    accept={ACCEPTED}
                    className="hidden"
                    tabIndex={-1}
                    disabled={!isDraftReady || isPending}
                    onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (file) {
                            if (file.size > MAX_BYTES) {
                                toast.error('El archivo supera los 10 MB.');
                                return;
                            }
                            onSelectFile(file);
                        }
                    }}
                />
                {uploaded && onRemove && (
                    <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Quitar ${doc.name}`}
                        disabled={isPending}
                        onClick={onRemove}
                    >
                        <X />
                    </Button>
                )}
            </div>
        </div>
    );
}

function DocumentGroup({
    title,
    caption,
    documents,
    uploadedByCode,
    pendingKind,
    isDraftReady,
    onUpload,
    onRemove,
}: {
    title: string;
    caption?: React.ReactNode;
    documents: Parameter[];
    uploadedByCode: Record<string, WasteRequestDocument>;
    pendingKind: string | null;
    isDraftReady: boolean;
    onUpload: (documentKind: string, file: File) => void;
    onRemove: (documentKind: string) => void;
}) {
    if (documents.length === 0) return null;
    const uploadedCount = documents.filter((doc) => !!uploadedByCode[doc.code]).length;
    return (
        <WizardSection
            title={title}
            hint={caption}
            actions={
                documents.length > 1 && (
                    <Badge variant="secondary" className="text-xs">
                        {uploadedCount} de {documents.length}
                    </Badge>
                )
            }
        >
            {documents.map((doc) => (
                <DocumentRow
                    key={doc.id}
                    doc={doc}
                    uploaded={uploadedByCode[doc.code]}
                    isPending={pendingKind === doc.code}
                    isDraftReady={isDraftReady}
                    onSelectFile={(file) => onUpload(doc.code, file)}
                    onRemove={() => onRemove(doc.code)}
                />
            ))}
        </WizardSection>
    );
}

export const DocumentsStep = memo(function DocumentsStep({
    requiredDocuments,
    supportDocuments,
    uploaded,
    onUpload,
    onRemove,
    isDraftReady,
}: {
    requiredDocuments: Parameter[];
    supportDocuments: Parameter[];
    uploaded: Record<string, WasteRequestDocument>;
    onUpload: (documentKind: string, file: File) => Promise<WasteRequestDocument>;
    onRemove: (documentKind: string) => Promise<void>;
    isDraftReady: boolean;
}) {
    const [pendingKind, setPendingKind] = useState<string | null>(null);

    const upload = useMutation({
        mutationFn: ({ documentKind, file }: { documentKind: string; file: File }) =>
            onUpload(documentKind, file),
        onMutate: ({ documentKind }) => setPendingKind(documentKind),
        onError: (error) =>
            toast.error((error as ApiError).message ?? 'No se pudo cargar el documento.'),
        onSettled: () => setPendingKind(null),
    });

    const remove = useMutation({
        mutationFn: (documentKind: string) => onRemove(documentKind),
        onMutate: (documentKind) => setPendingKind(documentKind),
        onError: (error) =>
            toast.error((error as ApiError).message ?? 'No se pudo quitar el documento.'),
        onSettled: () => setPendingKind(null),
    });

    return (
        <div className="flex flex-col gap-6">
            {!isDraftReady && (
                <p className="text-sm text-muted-foreground">Preparando carga de documentos…</p>
            )}

            <DocumentGroup
                title="Documentos obligatorios"
                caption={
                    requiredDocuments.length > 0 && (
                        <p className="text-sm text-muted-foreground">
                            Cargar estos documentos obligatorios es necesario para continuar.
                        </p>
                    )
                }
                documents={requiredDocuments}
                uploadedByCode={uploaded}
                pendingKind={pendingKind}
                isDraftReady={isDraftReady}
                onUpload={(kind, file) => upload.mutate({ documentKind: kind, file })}
                onRemove={(kind) => remove.mutate(kind)}
            />

            <DocumentGroup
                title="Documentos de soporte"
                caption={
                    supportDocuments.length > 0 && (
                        <p className="text-sm text-muted-foreground">
                            Opcionales. Carga cualquier archivo adicional que respalde tu solicitud.
                        </p>
                    )
                }
                documents={supportDocuments}
                uploadedByCode={uploaded}
                pendingKind={pendingKind}
                isDraftReady={isDraftReady}
                onUpload={(kind, file) => upload.mutate({ documentKind: kind, file })}
                onRemove={(kind) => remove.mutate(kind)}
            />

            {requiredDocuments.length === 0 &&
                supportDocuments.length === 0 && (
                    <p className="text-sm text-muted-foreground">
                        No hay documentos configurados para este paso. Puedes continuar.
                    </p>
                )}
        </div>
    );
});