import { useEffect, useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ResponsiveDialog, ResponsiveDialogContent } from '@/components/responsive-dialog';
import {
    Select,
    SelectContent,
    SelectGroup,
    SelectItem,
    SelectLabel,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { GeneratorForm } from './GeneratorForm';
import { generatorDocumentLabel, useGenerators } from './generators-api';

export function GeneratorSelect({
    id,
    basePath,
    value,
    onChange,
    preferredIds = [],
    invalid = false,
    describedBy,
}: {
    id: string;
    basePath: string | null;
    value: string;
    onChange: (generatorId: string) => void;
    preferredIds?: readonly string[];
    invalid?: boolean;
    describedBy?: string;
}) {
    const generators = useGenerators(basePath);
    const [formOpen, setFormOpen] = useState(false);

    const { preferred, others } = useMemo(() => {
        const active = (generators.data ?? []).filter((generator) => generator.active || generator.id === value);
        const preferredSet = new Set(preferredIds);
        return {
            preferred: active.filter((generator) => preferredSet.has(generator.id)),
            others: active.filter((generator) => !preferredSet.has(generator.id)),
        };
    }, [generators.data, preferredIds, value]);

    const fallbackId = useMemo(() => {
        if (preferred.length === 1) return preferred[0]!.id;
        return others.find((generator) => generator.isClient)?.id ?? null;
    }, [preferred, others]);

    useEffect(() => {
        if (!value && fallbackId) onChange(fallbackId);
    }, [value, fallbackId, onChange]);

    const placeholder = !basePath
        ? 'Selecciona primero el cliente'
        : generators.isPending
          ? 'Cargando…'
          : 'Selecciona el generador';

    const renderItem = (generator: (typeof others)[number]) => (
        <SelectItem key={generator.id} value={generator.id}>
            <span className="flex flex-col">
                <span>
                    {generator.name}
                    {generator.isClient ? ' — el mismo cliente' : ''}
                </span>
                <span className="text-xs text-muted-foreground">{generatorDocumentLabel(generator)}</span>
            </span>
        </SelectItem>
    );

    return (
        <div className="flex gap-2">
            <Select value={value || undefined} onValueChange={onChange} disabled={!basePath}>
                <SelectTrigger
                    id={id}
                    className="w-full min-w-0"
                    aria-invalid={invalid}
                    aria-describedby={describedBy}
                >
                    <SelectValue placeholder={placeholder} />
                </SelectTrigger>
                <SelectContent>
                    {preferred.length > 0 && (
                        <SelectGroup>
                            <SelectLabel>De la solicitud</SelectLabel>
                            {preferred.map(renderItem)}
                        </SelectGroup>
                    )}
                    {others.length > 0 && (
                        <SelectGroup>
                            {preferred.length > 0 && <SelectLabel>Otros del cliente</SelectLabel>}
                            {others.map(renderItem)}
                        </SelectGroup>
                    )}
                </SelectContent>
            </Select>
            <Button
                type="button"
                variant="outline"
                size="icon"
                disabled={!basePath}
                aria-label="Nuevo generador"
                title="Nuevo generador"
                onClick={() => setFormOpen(true)}
            >
                <Plus />
            </Button>
            <ResponsiveDialog open={formOpen} onOpenChange={setFormOpen}>
                <ResponsiveDialogContent className="sm:max-w-xl">
                    {formOpen && basePath && (
                        <GeneratorForm
                            basePath={basePath}
                            onDone={(saved) => {
                                setFormOpen(false);
                                if (saved) onChange(saved.id);
                            }}
                        />
                    )}
                </ResponsiveDialogContent>
            </ResponsiveDialog>
        </div>
    );
}
