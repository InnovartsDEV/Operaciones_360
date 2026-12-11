import { documentNumberInputMode, sanitizeDocumentNumber } from '@/lib/input-masks';
import { useMemo, useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { createGeneratorSchema, type Generator } from '@repo/shared';
import { AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, type ApiError } from '@/lib/api-client';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useOnlineStatus } from '../../../hooks/use-online-status';
import { generatorKeys, useGeneratorDocumentTypes } from './generators-api';

export function GeneratorForm({
    basePath,
    generator,
    onDone,
}: {
    basePath: string;
    generator?: Generator;
    onDone: (generator?: Generator) => void;
}) {
    const isOnline = useOnlineStatus();
    const queryClient = useQueryClient();
    const documentTypes = useGeneratorDocumentTypes(basePath);
    const [name, setName] = useState(generator?.name ?? '');
    const [documentTypeId, setDocumentTypeId] = useState(generator?.documentTypeId ?? '');
    const [documentNumber, setDocumentNumber] = useState(generator?.documentNumber ?? '');
    const [submitted, setSubmitted] = useState(false);

    const documentTypeCode = documentTypes.data?.find((type) => type.id === documentTypeId)?.code ?? null;
    const payload = useMemo(() => ({ name, documentTypeId, documentNumber }), [name, documentTypeId, documentNumber]);
    const parsed = useMemo(() => createGeneratorSchema.safeParse(payload), [payload]);
    const fieldErrors = useMemo(() => {
        const errors: Record<string, string> = {};
        if (parsed.success) return errors;
        for (const issue of parsed.error.issues) {
            const key = String(issue.path[0] ?? '');
            if (key && !errors[key]) errors[key] = issue.message;
        }
        return errors;
    }, [parsed]);
    const errorOf = (field: string) => (submitted ? fieldErrors[field] : undefined);

    const save = useMutation({
        mutationFn: () =>
            generator
                ? apiClient.patch<Generator>(`${basePath}/${generator.id}`, payload)
                : apiClient.post<Generator>(basePath, payload),
        onSuccess: (saved) => {
            toast.success(generator ? 'Generador actualizado.' : 'Generador agregado.');
            queryClient.setQueryData<Generator[]>(generatorKeys.list(basePath), (previous) =>
                previous
                    ? previous.some((item) => item.id === saved.id)
                        ? previous.map((item) => (item.id === saved.id ? saved : item))
                        : [...previous, saved]
                    : previous,
            );
            onDone(saved);
            void queryClient.invalidateQueries({ queryKey: generatorKeys.all });
        },
    });

    function handleSubmit(event: FormEvent) {
        event.preventDefault();
        event.stopPropagation();
        setSubmitted(true);
        if (!parsed.success) return;
        save.mutate();
    }

    return (
        <>
            <DialogHeader>
                <DialogTitle>{generator ? 'Editar generador' : 'Agregar generador'}</DialogTitle>
                <DialogDescription>
                    {generator
                        ? 'Modifica el nombre o el documento del generador.'
                        : 'Empresa o persona que genera los residuos. Si ya existe con ese documento, se asocia sin duplicarlo.'}
                </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                {save.error && (
                    <Alert variant="destructive">
                        <AlertCircle />
                        <AlertDescription>
                            {(save.error as ApiError).message ?? 'No se pudo guardar el generador.'}
                        </AlertDescription>
                    </Alert>
                )}
                <div className="grid gap-4 sm:grid-cols-2">
                    <div className="grid gap-2 sm:col-span-2">
                        <Label htmlFor="generator-name">
                            Nombre o razón social<span className="text-destructive"> *</span>
                        </Label>
                        <Input
                            id="generator-name"
                            value={name}
                            maxLength={200}
                            aria-invalid={!!errorOf('name')}
                            onChange={(event) => setName(event.target.value)}
                        />
                        {errorOf('name') && <p className="text-xs text-destructive">{errorOf('name')}</p>}
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="generator-document-type">
                            Tipo de documento<span className="text-destructive"> *</span>
                        </Label>
                        <Select value={documentTypeId || undefined} onValueChange={setDocumentTypeId}>
                            <SelectTrigger
                                id="generator-document-type"
                                className="w-full"
                                aria-invalid={!!errorOf('documentTypeId')}
                            >
                                <SelectValue placeholder={documentTypes.isPending ? 'Cargando…' : 'Selecciona un tipo'} />
                            </SelectTrigger>
                            <SelectContent>
                                {(documentTypes.data ?? []).map((type) => (
                                    <SelectItem key={type.id} value={type.id}>
                                        {type.name}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                        {errorOf('documentTypeId') && (
                            <p className="text-xs text-destructive">{errorOf('documentTypeId')}</p>
                        )}
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="generator-document-number">
                            Número de identificación<span className="text-destructive"> *</span>
                        </Label>
                        <Input
                            id="generator-document-number"
                            value={documentNumber}
                            maxLength={50}
                            aria-invalid={!!errorOf('documentNumber')}
                            inputMode={documentNumberInputMode(documentTypeCode)}
                            onChange={(event) => setDocumentNumber(sanitizeDocumentNumber(documentTypeCode, event.target.value))}
                        />
                        {errorOf('documentNumber') && (
                            <p className="text-xs text-destructive">{errorOf('documentNumber')}</p>
                        )}
                    </div>
                </div>
                <div className="flex flex-wrap justify-end gap-2">
                    <Button type="button" variant="ghost" onClick={() => onDone()}>
                        Cancelar
                    </Button>
                    <Button type="submit" disabled={save.isPending || !isOnline}>
                        {save.isPending ? 'Guardando…' : 'Guardar'}
                    </Button>
                </div>
            </form>
        </>
    );
}
