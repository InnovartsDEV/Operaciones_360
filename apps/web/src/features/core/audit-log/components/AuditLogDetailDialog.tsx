import { formatDateTime } from '@/lib/date-time';
import { useState } from 'react';
import type { AuditLog } from '@repo/shared';
import { ArrowRight, Check, ChevronDown, Copy } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import {
    actionInfo,
    auditChanges,
    auditDisplayName,
    auditSnapshot,
    describeAuditValue,
    entityLabel,
    fieldLabel,
    formatAuditValue,
    isEmptyAuditValue,
    type AuditValueNode,
} from '../lib/audit-log';
import { Badge } from '../../../../components/ui/badge';
import { Button } from '../../../../components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '../../../../components/ui/collapsible';
import { Separator } from '../../../../components/ui/separator';
import { DialogDescription, DialogHeader, DialogTitle } from '../../../../components/ui/dialog';

const RESULT_KEYS = new Set(['success', 'statuscode', 'message']);

function normalizeKey(key: string) {
    return key.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function shortId(value: string) {
    return value.length > 12 ? `…${value.slice(-7)}` : value;
}

function initials(name: string | null | undefined) {
    if (!name?.trim()) return '?';
    return name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((part) => part[0]?.toUpperCase() ?? '')
        .join('');
}

function describeUserAgent(value: string | null | undefined) {
    if (!value?.trim()) return null;
    const raw = value.trim();

    let browser = 'Navegador';
    let version = '';
    if (/Edg\//.test(raw)) {
        browser = 'Edge';
        version = raw.match(/Edg\/([\d.]+)/)?.[1] ?? '';
    } else if (/Chrome\//.test(raw)) {
        browser = 'Chrome';
        version = raw.match(/Chrome\/([\d.]+)/)?.[1] ?? '';
    } else if (/Firefox\//.test(raw)) {
        browser = 'Firefox';
        version = raw.match(/Firefox\/([\d.]+)/)?.[1] ?? '';
    } else if (/Version\//.test(raw) && /Safari\//.test(raw)) {
        browser = 'Safari';
        version = raw.match(/Version\/([\d.]+)/)?.[1] ?? '';
    }

    const os = /Windows NT/.test(raw)
        ? 'Windows'
        : /Android/.test(raw)
          ? 'Android'
          : /iPhone|iPad/.test(raw)
            ? 'iOS'
            : /Mac OS X/.test(raw)
              ? 'macOS'
              : /Linux/.test(raw)
                ? 'Linux'
                : null;

    const major = version.split('.')[0];
    const label = `${browser}${major ? ` ${major}` : ''}${os ? ` en ${os}` : ''}`;
    return { label, raw };
}

function asBoolean(value: unknown): boolean | null {
    if (typeof value === 'boolean') return value;
    if (typeof value === 'number') return value !== 0;
    if (typeof value === 'string') {
        const normalized = value.trim().toLowerCase();
        if (['true', 'sí', 'si', '1', 'ok'].includes(normalized)) return true;
        if (['false', 'no', '0'].includes(normalized)) return false;
    }
    return null;
}

function CopyButton({ value, label }: { value: string; label: string }) {
    const [copied, setCopied] = useState(false);

    async function copy() {
        try {
            await navigator.clipboard.writeText(value);
            setCopied(true);
            toast.success(`${label} copiado.`);
            window.setTimeout(() => setCopied(false), 1500);
        } catch {
            toast.error('No se pudo copiar.');
        }
    }

    return (
        <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="size-6 shrink-0"
            onClick={() => void copy()}
            aria-label={`Copiar ${label}`}
            title={`Copiar ${label}`}
        >
            {copied ? <Check /> : <Copy />}
        </Button>
    );
}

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
                    <span className="text-xs font-medium text-muted-foreground">{index + 1}.</span>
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
            className={`grid grid-cols-1 gap-1 p-3 sm:grid-cols-[10rem_minmax(0,1fr)] sm:gap-3 ${
                withBorder ? 'border-t border-border' : ''
            }`}
        >
            <span className="text-sm text-muted-foreground">{label}</span>
            <div className="min-w-0 break-all text-sm">{children}</div>
        </div>
    );
}

function ContextItem({
    label,
    value,
    mono,
}: {
    label: string;
    value: string | null | undefined;
    mono?: boolean;
}) {
    return (
        <div className="grid gap-0.5">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd
                className={cn(
                    'min-w-0 break-all text-sm text-foreground',
                    mono && 'font-mono text-xs',
                )}
            >
                {value?.trim() ? value : <span className="text-muted-foreground">—</span>}
            </dd>
        </div>
    );
}

function UserAgentItem({ value }: { value: string | null | undefined }) {
    const agent = describeUserAgent(value);
    return (
        <div className="grid gap-0.5">
            <dt className="text-xs text-muted-foreground">Navegador</dt>
            <dd className="min-w-0">
                {agent ? (
                    <>
                        <p className="text-sm text-foreground">{agent.label}</p>
                        <details className="mt-0.5 text-xs text-muted-foreground">
                            <summary className="cursor-pointer select-none underline-offset-2 hover:underline">
                                Ver detalles del navegador
                            </summary>
                            <p className="mt-1 rounded bg-muted px-2 py-1 font-mono text-[11px] break-all text-muted-foreground">
                                {agent.raw}
                            </p>
                        </details>
                    </>
                ) : (
                    <span className="text-sm text-muted-foreground">—</span>
                )}
            </dd>
        </div>
    );
}

function ContextId({ label, value }: { label: string; value: string | null | undefined }) {
    return (
        <div className="grid gap-0.5">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="flex min-w-0 items-center gap-1">
                {value ? (
                    <>
                        <span
                            title={value}
                            className="truncate font-mono text-xs text-foreground"
                        >
                            {shortId(value)}
                        </span>
                        <CopyButton value={value} label={label} />
                    </>
                ) : (
                    <span className="text-sm text-muted-foreground">—</span>
                )}
            </dd>
        </div>
    );
}

export function AuditLogDetailDialog({
    entry,
    onClose,
}: {
    entry: AuditLog;
    onClose: () => void;
}) {
    const [showEmpty, setShowEmpty] = useState(false);

    const info = actionInfo(entry.action);
    const displayName = auditDisplayName(entry);
    const changes = auditChanges(entry);
    const snapshot = auditSnapshot(entry);
    const isDeletion = entry.action.endsWith('.deleted');

    const normalizedKeys = new Set(snapshot.map(([key]) => normalizeKey(key)));
    const hasResultSummary = normalizedKeys.has('success') || normalizedKeys.has('statuscode');

    const resultKeys = hasResultSummary
        ? new Set(
              snapshot
                  .filter(([key]) => RESULT_KEYS.has(normalizeKey(key)))
                  .map(([key]) => key),
          )
        : new Set<string>();

    const resultEntries = snapshot.filter(
        ([key, value]) => resultKeys.has(key) && !isEmptyAuditValue(value),
    );
    const resultMap = new Map(resultEntries.map(([key, value]) => [normalizeKey(key), value]));

    const filledSnapshot = snapshot.filter(([, value]) => !isEmptyAuditValue(value));
    const emptyEntries = snapshot.filter(
        ([key, value]) => isEmptyAuditValue(value) && !resultKeys.has(key),
    );
    const otherFilled = filledSnapshot.filter(([key]) => !resultKeys.has(key));
    const emptyCount = emptyEntries.length;

    const successValue = resultMap.get('success');
    const successFlag = asBoolean(successValue);
    const statusValue = resultMap.get('statuscode');
    const messageValue = resultMap.get('message');

    return (
        <>
            <DialogHeader className="shrink-0 gap-1 border-b border-border px-4 pt-4 pr-12 pb-3">
                <DialogTitle className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline" className={info.className}>
                        {info.label}
                    </Badge>
                    <span>{entityLabel(entry.entityType)}</span>
                </DialogTitle>
                <DialogDescription className="flex flex-col gap-0.5">
                    <span>
                        {formatDateTime(entry.createdAt)}
                        {entry.actorName ? ` · ${entry.actorName}` : ''}
                    </span>
                    {displayName && (
                        <span className="text-xs font-medium text-foreground">{displayName}</span>
                    )}
                </DialogDescription>
            </DialogHeader>

            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
                <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_18rem] lg:grid-cols-[minmax(0,1fr)_20rem]">
                    <div className="flex min-w-0 flex-col gap-4">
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
                            <>
                                {resultEntries.length > 0 && (
                                    <section className="flex flex-col gap-2">
                                        <h3 className="text-sm font-medium text-foreground">Resultado</h3>
                                        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border p-3">
                                            {successValue !== undefined && (
                                                <Badge
                                                    variant={
                                                        successFlag === false
                                                            ? 'destructive'
                                                            : successFlag === true
                                                              ? 'default'
                                                              : 'outline'
                                                    }
                                                >
                                                    {successFlag === true
                                                        ? 'Operación exitosa'
                                                        : successFlag === false
                                                          ? 'Operación fallida'
                                                          : formatAuditValue(successValue)}
                                                </Badge>
                                            )}
                                            {statusValue !== undefined && (
                                                <Badge variant="outline">
                                                    HTTP {formatAuditValue(statusValue)}
                                                </Badge>
                                            )}
                                            {messageValue !== undefined && (
                                                <span className="min-w-0 text-sm text-muted-foreground">
                                                    Mensaje:{' '}
                                                    <span className="font-medium text-foreground">
                                                        <AuditValue node={describeAuditValue(messageValue)} />
                                                    </span>
                                                </span>
                                            )}
                                        </div>
                                    </section>
                                )}

                                {otherFilled.length > 0 && (
                                    <section className="flex flex-col gap-2">
                                        <h3 className="text-sm font-medium text-foreground">
                                            {isDeletion ? 'Datos eliminados' : 'Datos registrados'}
                                        </h3>
                                        <div className="rounded-lg border border-border">
                                            {otherFilled.map(([field, value], index) => (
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

                                {emptyCount > 0 && (
                                    <Collapsible open={showEmpty} onOpenChange={setShowEmpty}>
                                        <CollapsibleTrigger asChild>
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="sm"
                                                className="w-fit px-0 text-muted-foreground hover:text-foreground"
                                            >
                                                Campos vacíos ({emptyCount})
                                                <ChevronDown
                                                    className={cn(
                                                        'size-4 transition-transform',
                                                        showEmpty && 'rotate-180',
                                                    )}
                                                />
                                            </Button>
                                        </CollapsibleTrigger>
                                        <CollapsibleContent className="pt-2">
                                            <div className="rounded-lg border border-border">
                                                {emptyEntries.map(([field, value], index) => (
                                                    <DetailRow
                                                        key={field}
                                                        label={fieldLabel(field)}
                                                        withBorder={index > 0}
                                                    >
                                                        <AuditValue node={describeAuditValue(value)} />
                                                    </DetailRow>
                                                ))}
                                            </div>
                                        </CollapsibleContent>
                                    </Collapsible>
                                )}
                            </>
                        )}

                        {changes.length === 0 && snapshot.length === 0 && (
                            <p className="text-sm text-muted-foreground">
                                Este evento no registró detalle de los datos.
                            </p>
                        )}
                    </div>

                    <aside className="flex min-w-0 flex-col gap-2">
                        <h3 className="text-sm font-medium text-foreground">Contexto</h3>
                        <div className="flex flex-col gap-3 rounded-lg border border-border bg-muted/30 p-3">
                            <div className="flex items-center gap-2.5">
                                <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                                    {initials(entry.actorName)}
                                </div>
                                <div className="min-w-0">
                                    <p className="truncate text-sm font-medium text-foreground">
                                        {entry.actorName ?? 'Sin actor'}
                                    </p>
                                    <p className="truncate text-xs text-muted-foreground">
                                        {entry.actorEmail ?? 'Sin correo'}
                                    </p>
                                </div>
                            </div>

                            <Separator />

                            <div className="grid gap-2">
                                <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                                    Origen
                                </p>
                                <dl className="grid gap-3">
                                    <ContextItem
                                        label="Dirección IP"
                                        value={entry.ipAddress}
                                        mono
                                    />
                                    <UserAgentItem value={entry.userAgent} />
                                </dl>
                            </div>

                            <Separator />

                            <div className="grid gap-2">
                                <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                                    Trazabilidad
                                </p>
                                <dl className="grid gap-3">
                                    <ContextId label="ID del registro" value={entry.entityId} />
                                    <ContextId label="ID de solicitud" value={entry.requestId} />
                                </dl>
                            </div>
                        </div>
                    </aside>
                </div>
            </div>

            <div className="flex shrink-0 justify-end border-t border-border bg-popover px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
                <Button type="button" variant="outline" onClick={onClose}>
                    Cerrar
                </Button>
            </div>
        </>
    );
}
