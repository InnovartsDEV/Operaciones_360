import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import type { Parameter, WasteRequestDocument } from '@repo/shared';
import { CheckCircle2, FileUp } from 'lucide-react';
import { toast } from 'sonner';
import { ApiError } from '../../lib/api-client';

// A3 / E6: cliente nuevo — se piden los documentos obligatorios (RN-08)
// antes de dar el flujo por terminado. Solo puede mostrarse una vez existe
// un WasteRequest real (los documentos se suben contra su id).
export function DocumentsStep({
    requiredDocuments,
    onUpload,
}: {
    requiredDocuments: Parameter[];
    onUpload: (documentKind: string, file: File) => Promise<WasteRequestDocument>;
}) {
    const [uploaded, setUploaded] = useState<Record<string, WasteRequestDocument>>({});
    const [pendingKind, setPendingKind] = useState<string | null>(null);

    const upload = useMutation({
        mutationFn: ({ documentKind, file }: { documentKind: string; file: File }) =>
            onUpload(documentKind, file),
        onMutate: ({ documentKind }) => setPendingKind(documentKind),
        onSuccess: (document, { documentKind }) =>
            setUploaded((prev) => ({ ...prev, [documentKind]: document })),
        onError: (error) => toast.error((error as ApiError).message ?? 'No se pudo cargar el documento.'),
        onSettled: () => setPendingKind(null),
    });

    return (
        <div className="flex flex-col gap-3">
            <p className="text-sm text-muted-foreground">
                Este NIT no está registrado como cliente. Carga los documentos obligatorios para
                continuar (PDF, JPG o PNG, máx. 10 MB).
            </p>
            {requiredDocuments.map((doc) => {
                const isUploaded = !!uploaded[doc.code];
                const isPending = pendingKind === doc.code && upload.isPending;
                return (
                    <div
                        key={doc.id}
                        className="flex items-center justify-between gap-3 rounded-lg border border-border p-3"
                    >
                        <div className="flex items-center gap-2">
                            {isUploaded ? (
                                <CheckCircle2 className="size-4 text-primary" />
                            ) : (
                                <FileUp className="size-4 text-muted-foreground" />
                            )}
                            <span className="text-sm">{doc.name}</span>
                        </div>
                        <label className="cursor-pointer">
                            <span className="text-sm font-medium text-primary underline-offset-2 hover:underline">
                                {isPending ? 'Cargando…' : isUploaded ? 'Reemplazar' : 'Cargar archivo'}
                            </span>
                            <input
                                type="file"
                                accept=".pdf,.jpg,.jpeg,.png"
                                className="hidden"
                                disabled={isPending}
                                onChange={(e) => {
                                    const file = e.target.files?.[0];
                                    e.target.value = '';
                                    if (file) upload.mutate({ documentKind: doc.code, file });
                                }}
                            />
                        </label>
                    </div>
                );
            })}
        </div>
    );
}
