import { formatDateTime } from '@/lib/date-time';
import { useState } from 'react';
import type { AuditLog } from '@repo/shared';
import { ArrowRight } from 'lucide-react';
import {
    actionInfo,
    auditChanges,
    auditSnapshot,
    describeAuditValue,
    entityLabel,
    fieldLabel,
    isEmptyAuditValue,
    type AuditValueNode,
} from '../lib/audit-log';
import { Badge } from '../../../../components/ui/badge';
import { Button } from '../../../../components/ui/button';
import { Separator } from '../../../../components/ui/separator';
import { DialogDescription, DialogHeader, DialogTitle } from '../../../../components/ui/dialog';

function AuditValue({ node }: { node: AuditValueNode }) {
    if (node.kind === 'text') {
        return (
            <span className={node.muted ? 'text-muted-foreground' : 'text-foreground'}>
                {node.text}
            </span>
        );
    }

    if (node.kind === 'id') {
        return (
            <span
                title={node.full}
                className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-muted-foreground"
            >
                {node.short}
            </span>
        );
    }

    if (node.kind === 'fields') {
        return (
            <div className="flex flex-col gap-0.5">
                {node.fields.map(([key, child]) => (
                    <div key={key} className="flex flex-wrap items-baseline gap-1.5">
                        <span className="text-xs text-muted-foreground">{fieldLabel(key)}:</span>
                        <AuditValue node={child} />
                    </div>
                ))}
            </div>
        );
    }

    return (
        <div className="flex flex-col gap-2">
            {node.items.map((child, index) => (
                <div key={index} className="border-l-2 border-border pl-2">
                    <span className="text-xs font-medium text-muted-foreground">
                        {index + 1}.
                    </span>
                    <div className="mt-0.5">
                        <AuditValue node={child} />
                    </div>
                </div>
            ))}
        </div>
    );
}

function DetailRow({
    label,
    children,
    withBorder,
}: {
    label: string;
    children: React.ReactNode;
    withBorder: boolean;
}) {
    return (
        <div
            className={`grid grid-cols-1 gap-1 p-3 sm:grid-cols-[11rem_minmax(0,1fr)] sm:gap-3 ${
                withBorder ? 'border-t border-border' : ''
            }`}
        >
            <span className="text-sm text-muted-foreground">{label}</span>
            <div className="min-w-0 break-all text-sm">{children}</div>
        </div>
    );
}

function ContextRow({ label, value }: { label: string; value: string | null | undefined }) {
    return (
        <div className="grid grid-cols-1 gap-0.5 text-sm sm:grid-cols-[9rem_minmax(0,1fr)] sm:gap-2">
            <span className="text-muted-foreground">{label}</span>
            <span className="min-w-0 wrap-break-word text-foreground">
                {value?.trim() ? value : '—'}
            </span>
        </div>
    );
}

export function AuditLogDetailDialog({ entry }: { entry: AuditLog }) {
    const [showEmpty, setShowEmpty] = useState(false);

    const info = actionInfo(entry.action);
    const changes = auditChanges(entry);
    const snapshot = auditSnapshot(entry);
    const isDeletion = entry.action.endsWith('.deleted');

    const filledSnapshot = snapshot.filter(([, value]) => !isEmptyAuditValue(value));
    const emptyCount = snapshot.length - filledSnapshot.length;
    const visibleSnapshot = showEmpty ? snapshot : filledSnapshot;

    return (
        <>
            <DialogHeader>
                <DialogTitle className="flex flex-wrap items-center gap-2">
                    <Badge variant={info.variant}>{info.label}</Badge>
                    {entityLabel(entry.entityType)}
                </DialogTitle>
                <DialogDescription>
                    {formatDateTime(entry.createdAt)}
                    {entry.actorName ? ` · ${entry.actorName}` : ''}
                </DialogDescription>
            </DialogHeader>

            <div className="flex flex-col gap-4 overflow-x-hidden">
                {changes.length > 0 && (
                    <section className="flex flex-col gap-2">
                        <h3 className="text-sm font-medium text-foreground">Campos modificados</h3>
                        <div className="rounded-lg border border-border">
                            {changes.map(([field, change], index) => (
                                <DetailRow
                                    key={field}
                                    label={fieldLabel(field)}
                                    withBorder={index > 0}
                                >
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span className="min-w-0 rounded bg-destructive/10 px-1.5 py-0.5 text-destructive line-through">
                                            <AuditValue node={describeAuditValue(change.from)} />
                                        </span>
                                        <ArrowRight className="size-3.5 shrink-0 text-muted-foreground" />
                                        <span className="min-w-0 rounded bg-primary/10 px-1.5 py-0.5">
                                            <AuditValue node={describeAuditValue(change.to)} />
                                        </span>
                                    </div>
                                </DetailRow>
                            ))}
                        </div>
                    </section>
                )}

                {changes.length === 0 && snapshot.length > 0 && (
                    <section className="flex flex-col gap-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <h3 className="text-sm font-medium text-foreground">
                                {isDeletion ? 'Datos eliminados' : 'Datos registrados'}
                            </h3>
                            {emptyCount > 0 && (
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => setShowEmpty((value) => !value)}
                                >
                                    {showEmpty
                                        ? 'Ocultar campos vacíos'
                                        : `Mostrar ${emptyCount} campos vacíos`}
                                </Button>
                            )}
                        </div>
                        <div className="rounded-lg border border-border">
                            {visibleSnapshot.map(([field, value], index) => (
                                <DetailRow
                                    key={field}
                                    label={fieldLabel(field)}
                                    withBorder={index > 0}
                                >
                                    <AuditValue node={describeAuditValue(value)} />
                                </DetailRow>
                            ))}
                        </div>
                    </section>
                )}

                {changes.length === 0 && snapshot.length === 0 && (
                    <p className="text-sm text-muted-foreground">
                        Este evento no registró detalle de los datos.
                    </p>
                )}

                <Separator />

                <section className="flex flex-col gap-2">
                    <h3 className="text-sm font-medium text-foreground">Contexto</h3>
                    <ContextRow label="Actor" value={entry.actorName} />
                    <ContextRow label="Correo" value={entry.actorEmail} />
                    <ContextRow label="Dirección IP" value={entry.ipAddress} />
                    <ContextRow label="Navegador" value={entry.userAgent} />
                    <ContextRow label="ID del registro" value={entry.entityId} />
                    <ContextRow label="ID de solicitud" value={entry.requestId} />
                </section>
            </div>
        </>
    );
}
