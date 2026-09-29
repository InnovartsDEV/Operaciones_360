import { useMemo } from 'react';
import type { Scale } from '@repo/shared';
import { Radio } from 'lucide-react';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '../ui/select';

export function FieldError({ id, message }: { id: string; message: string | null }) {
    if (!message) return null;
    return (
        <p id={id} className="text-xs text-destructive">
            {message}
        </p>
    );
}

export function ScaleSelectField({
    id,
    label,
    scales,
    siteNameById,
    value,
    onChange,
    error,
    emptyMessage,
}: {
    id: string;
    label: string;
    scales: Scale[];
    siteNameById: Map<string, string>;
    value: string;
    onChange: (value: string) => void;
    error: string | null;
    emptyMessage: string;
}) {
    const groups = useMemo(() => {
        const bySite = new Map<string, Scale[]>();
        for (const scale of scales) {
            const list = bySite.get(scale.disposalSiteId) ?? [];
            list.push(scale);
            bySite.set(scale.disposalSiteId, list);
        }
        return [...bySite.entries()]
            .map(([siteId, siteScales]) => ({
                siteId,
                siteName: siteNameById.get(siteId) ?? 'Sitio sin nombre',
                scales: [...siteScales].sort((a, b) => a.name.localeCompare(b.name, 'es')),
            }))
            .sort((a, b) => a.siteName.localeCompare(b.siteName, 'es'));
    }, [scales, siteNameById]);

    const errorId = `${id}-error`;

    return (
        <div className="grid gap-2">
            <Label htmlFor={id}>{label}</Label>
            <Select value={value || undefined} onValueChange={onChange} disabled={scales.length === 0}>
                <SelectTrigger
                    id={id}
                    className="w-full"
                    aria-invalid={!!error}
                    aria-describedby={error ? errorId : undefined}
                >
                    <SelectValue placeholder={scales.length === 0 ? emptyMessage : 'Selecciona una báscula'} />
                </SelectTrigger>
                <SelectContent>
                    {groups.map((group) => (
                        <SelectGroup key={group.siteId}>
                            <SelectLabel>{group.siteName}</SelectLabel>
                            {group.scales.map((scale) => (
                                <SelectItem key={scale.id} value={scale.id}>
                                    {scale.name}{' '}
                                    <span className="font-mono text-xs text-muted-foreground">{scale.code}</span>
                                </SelectItem>
                            ))}
                        </SelectGroup>
                    ))}
                </SelectContent>
            </Select>
            <FieldError id={errorId} message={error} />
        </div>
    );
}

export function WeightField({
    id,
    label,
    value,
    onChange,
    hint,
    error,
    onRead,
    reading = false,
    readDisabled = false,
}: {
    id: string;
    label: string;
    value: string;
    onChange: (value: string) => void;
    hint?: string | null;
    error: string | null;
    onRead?: () => void;
    reading?: boolean;
    readDisabled?: boolean;
}) {
    const hintId = `${id}-hint`;
    const errorId = `${id}-error`;
    const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(' ') || undefined;
    return (
        <div className="grid gap-2">
            <Label htmlFor={id}>{label}</Label>
            <div className="flex gap-2">
            <div className="relative flex-1">
                <Input
                    id={id}
                    inputMode="decimal"
                    autoComplete="off"
                    placeholder="0"
                    className="pr-10 text-right font-medium tabular-nums"
                    value={value}
                    onChange={(e) => onChange(e.target.value)}
                    aria-invalid={!!error}
                    aria-describedby={describedBy}
                />
                <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-muted-foreground"
                >
                    kg
                </span>
            </div>
                {onRead && (
                    <Button type="button" variant="outline" onClick={onRead} disabled={readDisabled || reading}>
                        <Radio />
                        {reading ? 'Leyendo…' : 'Leer báscula'}
                    </Button>
                )}
            </div>
            {hint && (
                <p id={hintId} className="text-xs text-muted-foreground">
                    {hint}
                </p>
            )}
            <FieldError id={errorId} message={error} />
        </div>
    );
}
