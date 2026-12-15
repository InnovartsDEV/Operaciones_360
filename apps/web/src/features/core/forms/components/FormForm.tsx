import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { CreateForm, Form } from '@repo/shared';
import { AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../../../../lib/api-client';
import { codeFromName } from '../../../../lib/code-from-name';
import { Button } from '../../../../components/ui/button';
import { Input } from '../../../../components/ui/input';
import { Label } from '../../../../components/ui/label';
import { Textarea } from '../../../../components/ui/textarea';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { DialogDescription, DialogHeader, DialogTitle } from '../../../../components/ui/dialog';
import { useOnlineStatus } from '../../../../hooks/use-online-status';

export const formsQueryKey = ['forms'] as const;

const emptyForm: CreateForm = { code: '', name: '', description: '' };

export function FormForm({ form: existingForm, onDone }: { form?: Form; onDone: () => void }) {
    const isOnline = useOnlineStatus();
    const queryClient = useQueryClient();
    const [form, setForm] = useState<CreateForm>(
        existingForm
            ? { code: existingForm.code, name: existingForm.name, description: existingForm.description ?? '' }
            : emptyForm,
    );

    const save = useMutation({
        mutationFn: async () => {
            if (existingForm) {
                return apiClient.patch<Form>(`/api/forms/${existingForm.id}`, {
                    name: form.name,
                    description: form.description,
                });
            }
            return apiClient.post<Form>('/api/forms', form);
        },
        onSuccess: async () => {
            toast.success(existingForm ? 'Formulario actualizado.' : 'Formulario creado.');
            await queryClient.invalidateQueries({ queryKey: formsQueryKey });
            onDone();
        },
    });

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        save.mutate();
    }

    return (
        <>
            <DialogHeader>
                <DialogTitle>{existingForm ? 'Editar formulario' : 'Crear formulario'}</DialogTitle>
                <DialogDescription>
                    {existingForm
                        ? 'Modifica el nombre y la descripción del formulario.'
                        : 'Completa los datos para crear un formulario. Podrás agregar campos después.'}
                </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                {save.error && (
                    <Alert variant="destructive">
                        <AlertCircle />
                        <AlertDescription>
                            {(save.error as ApiError).message ?? 'No se pudo guardar el formulario.'}
                        </AlertDescription>
                    </Alert>
                )}
                <div className="flex flex-col gap-4">
                    <div className="grid gap-2">
                        <Label htmlFor="form-code">Código</Label>
                        <Input
                            id="form-code"
                            required
                            disabled={!!existingForm}
                            value={form.code}
                            onChange={(e) => setForm({ ...form, code: e.target.value })}
                        />
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="form-name">Nombre</Label>
                        <Input
                            id="form-name"
                            required
                            value={form.name}
                            onChange={(e) => {
                                const name = e.target.value;
                                setForm((prev) => ({
                                    ...prev,
                                    name,
                                    code: existingForm ? prev.code : codeFromName(name),
                                }));
                            }}
                        />
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="form-description">Descripción</Label>
                        <Textarea
                            id="form-description"
                            className="min-h-20"
                            value={form.description ?? ''}
                            onChange={(e) => setForm({ ...form, description: e.target.value })}
                        />
                    </div>
                </div>
                <div className="flex flex-wrap justify-end gap-2">
                    <Button type="button" variant="ghost" onClick={onDone}>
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
