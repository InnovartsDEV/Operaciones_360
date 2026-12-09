import type { QuoteDocument, QuoteRequiredDocument } from '@repo/shared';
import { Download, Eye, FileCheck2, FileUp } from 'lucide-react';
import { Button } from '../../../../components/ui/button';
import { quoteDocumentUploadLabel } from '../lib/quote-documents';
import { cn } from '../../../../lib/utils';

export function QuoteDocumentRow({
    doc,
    uploaded,
    pending,
    disabled,
    onView,
    onUpload,
    highlight = false,
}: {
    doc: QuoteRequiredDocument;
    uploaded: QuoteDocument[];
    pending: boolean;
    disabled: boolean;
    onView: (documentId: string) => void;
    onUpload: (file: File) => void;
    highlight?: boolean;
}) {
    const inputId = `quote-doc-${doc.code}`;
    const hasUploaded = uploaded.length > 0;
    const replaces = doc.maxFiles <= 1;
    const full = !replaces && uploaded.length >= doc.maxFiles;
    const actionLabel = pending
        ? 'Cargando…'
        : !hasUploaded
          ? quoteDocumentUploadLabel(doc)
          : replaces
            ? 'Reemplazar'
            : 'Agregar otro';

    return (
        <div
            className={`flex flex-col gap-3 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between ${
                hasUploaded ? 'border-primary/30 bg-primary/5' : 'border-border'
            }`}
        >
            <div className="flex min-w-0 items-center gap-3">
                <div
                    className={`flex size-9 shrink-0 items-center justify-center rounded-md ${
                        hasUploaded ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground'
                    }`}
                >
                    {hasUploaded ? <FileCheck2 className="size-4" /> : <FileUp className="size-4" />}
                </div>
                <div className="flex min-w-0 flex-col gap-0.5">
                    <span className="text-sm font-medium text-foreground sm:truncate">{doc.name}</span>
                    {!replaces && (
                        <span className="text-xs text-muted-foreground">
                            {uploaded.length} de {doc.maxFiles} archivos
                            {full && ' · máximo alcanzado'}
                        </span>
                    )}
                    {uploaded.map((file) => (
                        <button
                            key={file.id}
                            type="button"
                            onClick={() => onView(file.id)}
                            className="inline-flex min-w-0 items-center gap-1 text-left text-xs font-medium text-primary underline-offset-2 hover:underline"
                        >
                            <Eye className="size-3 shrink-0" />
                            <span className="truncate">{file.name}</span>
                        </button>
                    ))}
                </div>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
                {doc.templateUrl && (
                    <Button asChild variant="outline" size="sm">
                        <a href={doc.templateUrl} target="_blank" rel="noreferrer">
                            <Download />
                            Descargar
                        </a>
                    </Button>
                )}
                {full ? (
                    <Button variant="outline" size="sm" disabled>
                        <FileCheck2 />
                        Completo
                    </Button>
                ) : (
                    <Button asChild variant={hasUploaded ? 'outline' : 'default'} size="sm" disabled={disabled}>
                        <label
                            htmlFor={inputId}
                            className={cn('cursor-pointer', highlight && !hasUploaded && !disabled && 'heartbeat-ring')}
                        >
                            <FileUp />
                            {actionLabel}
                            <input
                                id={inputId}
                                type="file"
                                accept=".pdf,.jpg,.jpeg,.png,.doc,.docx,.xls,.xlsx"
                                className="hidden"
                                disabled={disabled}
                                onChange={(e) => {
                                    const file = e.target.files?.[0];
                                    e.target.value = '';
                                    if (file) onUpload(file);
                                }}
                            />
                        </label>
                    </Button>
                )}
            </div>
        </div>
    );
}
