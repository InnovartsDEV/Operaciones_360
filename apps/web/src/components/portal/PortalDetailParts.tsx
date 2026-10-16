import { useState, type ReactNode } from 'react';
import type { WasteRequestDocument } from '@repo/shared';
import { AlertTriangle, Download } from 'lucide-react';
import { statusToneClasses, type StatusPresentation } from '../../lib/portal-status';
import { cn } from '../../lib/utils';
import { Card, CardContent } from '../ui/card';
import { DocumentViewerDialog } from '../DocumentViewerDialogLazy';

export function AcceptBlockedNotice({ message, className }: { message: string; className?: string }) {
    return (
        <div
            role="status"
            className={cn(
                'flex items-start gap-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-[13px] text-foreground',
                className,
            )}
        >
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>{message}</span>
        </div>
    );
}

export function StatusIcon({ presentation }: { presentation: StatusPresentation }) {
    const Icon = presentation.icon;
    return (
        <span
            className={cn(
                'flex size-9 shrink-0 items-center justify-center rounded-full',
                statusToneClasses[presentation.tone],
            )}
        >
            <Icon className="size-4.5" />
        </span>
    );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
    return (
        <Card size="sm" className="rounded-lg">
            <CardContent className="flex flex-col gap-2.5">
                <h2 className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                    {title}
                </h2>
                <div className="flex flex-col gap-2">{children}</div>
            </CardContent>
        </Card>
    );
}

export function Row({
    label,
    value,
    emphasis = 'value',
}: {
    label: string;
    value: string;
    emphasis?: 'value' | 'label';
}) {
    return (
        <div className="flex items-baseline justify-between gap-4 text-sm">
            <span className={emphasis === 'label' ? 'text-foreground' : 'text-muted-foreground'}>
                {label}
            </span>
            <span
                className={cn(
                    'text-right font-medium',
                    emphasis === 'label' ? 'text-muted-foreground' : 'text-foreground',
                )}
            >
                {value}
            </span>
        </div>
    );
}

export function ExternalDocumentLink({ label, url }: { label: string; url: string }) {
    return (
        <a
            href={url}
            target="_blank"
            rel="noreferrer"
            className="flex items-center justify-between gap-2 rounded-md border border-border px-3 py-2.5 text-[13px] text-foreground transition-colors hover:bg-muted"
        >
            <span className="min-w-0 flex-1 truncate">{label}</span>
            <Download className="size-4 shrink-0 text-muted-foreground" />
        </a>
    );
}

export function DocumentLink({
    wasteRequestId,
    document,
}: {
    wasteRequestId: string;
    document: WasteRequestDocument;
}) {
    const [viewerOpen, setViewerOpen] = useState(false);
    const downloadUrl = `${import.meta.env.VITE_API_URL}/api/client-portal/waste-requests/${wasteRequestId}/documents/${document.id}`;

    return (
        <>
            <div className="flex items-center justify-between gap-2 rounded-md border border-border px-3 py-2.5 text-[13px] transition-colors hover:bg-muted">
                <button
                    type="button"
                    onClick={() => setViewerOpen(true)}
                    className="min-w-0 flex-1 truncate text-left text-foreground"
                >
                    {document.originalName}
                </button>
                <a
                    href={downloadUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="shrink-0 text-muted-foreground hover:text-foreground"
                >
                    <Download className="size-4" />
                    <span className="sr-only">Descargar {document.originalName}</span>
                </a>
            </div>
            <DocumentViewerDialog
                open={viewerOpen}
                onOpenChange={setViewerOpen}
                documents={[
                    {
                        uri: downloadUrl,
                        fileType: document.mimeType,
                        fileName: document.originalName,
                    },
                ]}
            />
        </>
    );
}
