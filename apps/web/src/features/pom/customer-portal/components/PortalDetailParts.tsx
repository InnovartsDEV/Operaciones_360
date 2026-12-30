import { useState, type ReactNode } from 'react';
import type { WasteRequestDocument } from '@repo/shared';
import {
    AlertTriangle,
    Download,
    ExternalLink,
    Eye,
    FileCheck,
    FileText,
    Image as ImageIcon,
} from 'lucide-react';
import { statusToneClasses, type StatusPresentation } from '../lib/portal-status';
import { cn } from '../../../../lib/utils';
import { SOFT_TINT_CLASS } from '../../../../lib/tone-colors';
import { Button } from '../../../../components/ui/button';
import { Card, CardContent } from '../../../../components/ui/card';
import { DocumentViewerDialog } from '../../../../components/DocumentViewerDialogLazy';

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

export function Section({
    title,
    hint,
    children,
    variant = 'card',
}: {
    title: string;
    hint?: string;
    children: ReactNode;
    variant?: 'card' | 'inline';
}) {
    if (variant === 'inline') {
        return (
            <section className="flex min-w-0 flex-col gap-3 border-t border-border pt-6 first:border-t-0 first:pt-0">
                <div className="flex flex-col gap-0.5">
                    <h2 className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
                        {title}
                    </h2>
                    {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
                </div>
                <div className="flex flex-col gap-2">{children}</div>
            </section>
        );
    }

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

function formatBytes(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function documentPresentation(mimeType: string, fileName: string) {
    const extension = fileName.includes('.')
        ? fileName.split('.').pop()!.toUpperCase()
        : 'ARCHIVO';

    if (mimeType === 'application/pdf') {
        return {
            Icon: FileText,
            tone: SOFT_TINT_CLASS.error,
            meta: 'PDF · Vista previa disponible',
            viewable: true,
        };
    }

    if (mimeType.startsWith('image/')) {
        return {
            Icon: ImageIcon,
            tone: SOFT_TINT_CLASS.info,
            meta: `${extension} · Vista previa disponible`,
            viewable: true,
        };
    }

    return {
        Icon: FileCheck,
        tone: 'bg-muted text-muted-foreground',
        meta: extension,
        viewable: false,
    };
}

export function ExternalDocumentLink({ label, url }: { label: string; url: string }) {
    return (
        <div className="flex flex-col justify-between gap-3 rounded-lg border border-border p-3 transition-colors hover:border-primary/30 hover:bg-muted/30">
            <div className="flex items-start gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                    <FileText className="size-[18px]" />
                </span>
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="line-clamp-2 text-[13px] leading-snug font-medium text-foreground">
                        {label}
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                        Documento de la empresa
                    </span>
                </div>
            </div>
            <Button variant="outline" size="sm" className="w-full" asChild>
                <a href={url} target="_blank" rel="noreferrer">
                    <ExternalLink />
                    Abrir
                </a>
            </Button>
        </div>
    );
}

export function DocumentLink({
    wasteRequestId,
    document,
    className
}: {
    wasteRequestId: string;
    document: WasteRequestDocument;
    className?: string | undefined;
}) {
    const [viewerOpen, setViewerOpen] = useState(false);
    const downloadUrl = `${import.meta.env.VITE_API_URL}/api/customer-portal/waste-requests/${wasteRequestId}/documents/${document.id}`;
    const { Icon, tone, meta, viewable } = documentPresentation(
        document.mimeType,
        document.originalName,
    );

    return (
        <>
            <div className={`flex flex-col justify-between gap-3 rounded-lg border border-border p-3 transition-colors hover:border-primary/30 hover:bg-muted/30 ${className}`}>
                <div className="flex items-start gap-3">
                    <span
                        className={cn(
                            'flex size-10 shrink-0 items-center justify-center rounded-md',
                            tone,
                        )}
                    >
                        <Icon className="size-[18px]" />
                    </span>
                    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="line-clamp-2 text-[13px] leading-snug font-medium text-foreground">
                            {document.originalName}
                        </span>
                        <span className="text-[11px] text-muted-foreground">
                            {meta} · {formatBytes(document.sizeBytes)}
                        </span>
                    </div>
                </div>
                <div className="flex items-center gap-2">
                    {viewable ? (
                        <>
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="flex-1"
                                onClick={() => setViewerOpen(true)}
                            >
                                <Eye />
                                Ver
                            </Button>
                            <Button variant="ghost" size="icon-sm" asChild>
                                <a
                                    href={downloadUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    aria-label={`Descargar ${document.originalName}`}
                                >
                                    <Download className="size-4" />
                                </a>
                            </Button>
                        </>
                    ) : (
                        <Button variant="outline" size="sm" className="w-full" asChild>
                            <a href={downloadUrl} target="_blank" rel="noreferrer">
                                <Download />
                                Descargar
                            </a>
                        </Button>
                    )}
                </div>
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
