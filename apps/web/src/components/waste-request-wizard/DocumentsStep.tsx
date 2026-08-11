import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import type { Parameter, WasteRequestDocument } from '@repo/shared';
import { CheckCircle2, FileUp } from 'lucide-react';
import { toast } from 'sonner';
import { ApiError } from '../../lib/api-client';

function DocumentRow({
    doc,
    isUploaded,
    isPending,
    isDraftReady,
    onSelectFile,
}: {
    doc: Parameter;
    isUploaded: boolean;
    isPending: boolean;
    isDraftReady: boolean;
    onSelectFile: (file: File) => void;
}) {
    return (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-border p-3">
            <div className="flex items-center gap-2">
                {isUploaded ? (
                    <CheckCircle2 className="size-4 text-primary" />
                ) : (
                    <FileUp className="size-4 text-muted-foreground" />
                )}
                <span className="text-sm">{doc.name}</span>
            </div>
            <label className={isDraftReady ? 'cursor-pointer' : 'cursor-not-allowed opacity-50'}>
                <span className="text-sm font-medium text-primary underline-offset-2 hover:underline">
                    {isPending ? 'Cargando…' : isUploaded ? 'Reemplazar' : 'Cargar archivo'}
                </span>
                <input
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png"
                    className="hidden"
                    disabled={!isDraftReady || isPending}
                    onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (file) onSelectFile(file);
                    }}
                />
            </label>
        </div>
    );
}

// RN-08/09 (documentos obligatorios de cliente nuevo, o el RUT cuando el
// solicitante lo declara) más "Documentos Soporte" — carga libre, visible a
// cualquier solicitante, sin bloquear el avance del wizard.
export function DocumentsStep({
    requiredDocuments,
    supportDocuments,
    uploaded,
    onUpload,
    isDraftReady,
}: {
    requiredDocuments: Parameter[];
    supportDocuments: Parameter[];
    uploaded: Record<string, WasteRequestDocument>;
    onUpload: (documentKind: string, file: File) => Promise<WasteRequestDocument>;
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

    return (
        <div className="flex flex-col gap-6">
            {requiredDocuments.length > 0 && (
                <div className="flex flex-col gap-3">
                    <p className="text-sm text-muted-foreground">
                        Carga los documentos obligatorios para continuar (PDF, JPG o PNG, máx. 10 MB).
                    </p>
                    {!isDraftReady && (
                        <p className="text-sm text-muted-foreground">Preparando carga de documentos…</p>
                    )}
                    {requiredDocuments.map((doc) => (
                        <DocumentRow
                            key={doc.id}
                            doc={doc}
                            isUploaded={!!uploaded[doc.code]}
                            isPending={pendingKind === doc.code && upload.isPending}
                            isDraftReady={isDraftReady}
                            onSelectFile={(file) => upload.mutate({ documentKind: doc.code, file })}
                        />
                    ))}
                </div>
            )}

            {supportDocuments.length > 0 && (
                <div className="flex flex-col gap-3">
                    <p className="text-sm text-muted-foreground">
                        Documentos de soporte (opcional): carga cualquier archivo adicional que
                        respalde tu solicitud.
                    </p>
                    {requiredDocuments.length === 0 && !isDraftReady && (
                        <p className="text-sm text-muted-foreground">Preparando carga de documentos…</p>
                    )}
                    {supportDocuments.map((doc) => (
                        <DocumentRow
                            key={doc.id}
                            doc={doc}
                            isUploaded={!!uploaded[doc.code]}
                            isPending={pendingKind === doc.code && upload.isPending}
                            isDraftReady={isDraftReady}
                            onSelectFile={(file) => upload.mutate({ documentKind: doc.code, file })}
                        />
                    ))}
                </div>
            )}

            {requiredDocuments.length === 0 && supportDocuments.length === 0 && (
                <p className="text-sm text-muted-foreground">
                    No hay documentos configurados para este paso. Puedes continuar.
                </p>
            )}
        </div>
    );
}
