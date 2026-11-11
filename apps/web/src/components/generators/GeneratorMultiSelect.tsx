import { useState } from 'react';
import { Plus } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { ResponsiveDialog, ResponsiveDialogContent } from '@/components/responsive-dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { GeneratorForm } from './GeneratorForm';
import { generatorDocumentLabel, useGenerators } from './generators-api';

export function GeneratorMultiSelect({
    basePath,
    value,
    onChange,
    canAdd = true,
}: {
    basePath: string | null;
    value: string[];
    onChange: (ids: string[]) => void;
    canAdd?: boolean;
}) {
    const generators = useGenerators(basePath);
    const [formOpen, setFormOpen] = useState(false);
    const options = (generators.data ?? []).filter((generator) => generator.active || value.includes(generator.id));

    function toggle(id: string, checked: boolean) {
        onChange(checked ? [...value, id] : value.filter((current) => current !== id));
    }

    if (!basePath) {
        return <p className="text-sm text-muted-foreground">Selecciona primero el cliente.</p>;
    }

    return (
        <div className="flex flex-col gap-3">
            {generators.isPending ? (
                <Skeleton className="h-12 w-full rounded-lg" />
            ) : options.length === 0 ? (
                <p className="text-sm text-muted-foreground">Aún no hay generadores. Agrega el primero.</p>
            ) : (
                <div className="flex flex-col overflow-hidden rounded-lg border border-border">
                    {options.map((generator) => {
                        const id = `generator-option-${generator.id}`;
                        return (
                            <label
                                key={generator.id}
                                htmlFor={id}
                                className="flex cursor-pointer items-start gap-3 border-b border-border p-3 transition-colors last:border-b-0 hover:bg-muted/40"
                            >
                                <Checkbox
                                    id={id}
                                    checked={value.includes(generator.id)}
                                    onCheckedChange={(checked) => toggle(generator.id, checked === true)}
                                />
                                <span className="flex flex-col gap-0.5">
                                    <span className="flex flex-wrap items-center gap-1.5 text-sm font-medium text-foreground">
                                        {generator.name}
                                        {generator.isClient && <Badge variant="secondary">El mismo cliente</Badge>}
                                    </span>
                                    <span className="text-xs text-muted-foreground">
                                        {generatorDocumentLabel(generator)}
                                    </span>
                                </span>
                            </label>
                        );
                    })}
                </div>
            )}
            {canAdd && (
                <div>
                    <Button type="button" variant="outline" size="sm" onClick={() => setFormOpen(true)}>
                        <Plus />
                        Agregar generador
                    </Button>
                </div>
            )}
            <ResponsiveDialog open={formOpen} onOpenChange={setFormOpen}>
                <ResponsiveDialogContent className="sm:max-w-xl">
                    {formOpen && (
                        <GeneratorForm
                            basePath={basePath}
                            onDone={(saved) => {
                                setFormOpen(false);
                                if (saved && !value.includes(saved.id)) onChange([...value, saved.id]);
                            }}
                        />
                    )}
                </ResponsiveDialogContent>
            </ResponsiveDialog>
        </div>
    );
}
