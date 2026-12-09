import { useState, type ChangeEvent, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CUANDO, type Parameter } from '@repo/shared';
import { AlertCircle, Eye, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../../../../lib/api-client';
import { formatDownloadUrl } from '../../../../lib/parameter-attributes';
import { wasteRequestCatalogsQueryKey } from '../../../../lib/waste-request-catalogs';
import {
    buildQuoteSignableDocumentAttributes,
    documentCodeFromName,
} from '../lib/quote-signable-documents';
import { Button } from '../../../../components/ui/button';
import { Input } from '../../../../components/ui/input';
import { Label } from '../../../../components/ui/label';
import { Checkbox } from '../../../../components/ui/checkbox';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { DialogDescription, DialogHeader, DialogTitle } from '../../../../components/ui/dialog';
import { useOnlineStatus } from '../../../../hooks/use-online-status';

const ALLOWED_TEMPLATE_EXTENSIONS = '.pdf,.doc,.docx';

export function QuoteSignableDocumentForm({
    document,
    parameterTypeId,
    onDone,
}: {
    document?: Parameter;
    parameterTypeId: string;
    onDone: () => void;
}) {
    const isOnline = useOnlineStatus();
    const queryClient = useQueryClient();
    const initialUrl = document?.attributes?.url;
    const [name, setName] = useState(document?.name ?? '');
    const [templateUrl, setTemplateUrl] = useState(typeof initialUrl === 'string' ? initialUrl : '');
    const [templateFileName, setTemplateFileName] = useState<string | null>(null);
    const [required, setRequired] = useState(document ? document.attributes?.cuando === CUANDO.COTIZACION_OBLIGATORIO : true);
    const [formError, setFormError] = useState<string | null>(null);

    const upload = useMutation({
        mutationFn: async (file: File) => {
            const formData = new FormData();
            formData.append('file', file);
            const result = await apiClient.postForm<{ storagePath: string }>(
                '/api/parameters/attribute-files',
                formData,
            );
            return { storagePath: result.storagePath, fileName: file.name };
        },
        onSuccess: ({ storagePath, fileName }) => {
            setTemplateUrl(storagePath);
            setTemplateFileName(fileName);
        },
        onError: (error) => {
            toast.error(error instanceof ApiError ? error.message : 'No se pudo subir la plantilla.');
        },
    });

    function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (file) upload.mutate(file);
    }

    const save = useMutation({
        mutationFn: async () => {
            const attributes = buildQuoteSignableDocumentAttributes({
                previous: document?.attributes,
                required,
                templateUrl,
            });
            if (document) {
                return apiClient.patch<Parameter>(`/api/parameters/${document.id}`, {
                    name: name.trim(),
                    attributes,
                });
            }
            const baseCode = documentCodeFromName(name) || 'DOCUMENTO_FIRMA';
            const payload = { parameterTypeId, name: name.trim(), active: true, attributes };
            try {
                return await apiClient.post<Parameter>('/api/parameters', { ...payload, code: baseCode });
            } catch (error) {
                if (!(error instanceof ApiError) || error.statusCode !== 409) throw error;
                const suffix = Date.now().toString().slice(-4);
                return apiClient.post<Parameter>('/api/parameters', { ...payload, code: `${baseCode}_${suffix}` });
            }
        },
        onSuccess: async () => {
            setFormError(null);
            toast.success(document ? 'Documento actualizado.' : 'Documento agregado.');
            await Promise.all([
                queryClient.invalidateQueries({ queryKey: ['parameters'] }),
                queryClient.invalidateQueries({ queryKey: wasteRequestCatalogsQueryKey }),
            ]);
            onDone();
        },
        onError: (error) => {
            setFormError(error instanceof Error ? error.message : 'No se pudo guardar el documento.');
        },
    });

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        save.mutate();
    }

    const canSave = name.trim().length > 0 && templateUrl.length > 0 && !upload.isPending && !save.isPending && isOnline;

    return (
        <>
            <DialogHeader>
                <DialogTitle>{document ? 'Editar documento para firmar' : 'Agregar documento para firmar'}</DialogTitle>
                <DialogDescription>
                    El cliente descargará la plantilla al abrir la cotización, la firmará y la subirá.
                </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                {formError && (
                    <Alert variant="destructive">
                        <AlertCircle />
                        <AlertDescription>{formError}</AlertDescription>
                    </Alert>
                )}
                <div className="grid gap-2">
                    <Label htmlFor="qsd-name">Nombre</Label>
                    <Input
                        id="qsd-name"
                        required
                        placeholder="Ej. Contrato de servicio"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                    />
                </div>
                <div className="grid gap-2">
                    <Label htmlFor="qsd-template">Plantilla para descargar (PDF o Word)</Label>
                    <div className="flex flex-wrap items-center gap-2">
                        <Label
                            htmlFor="qsd-template"
                            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-input px-2.5 text-sm font-medium hover:bg-accent"
                        >
                            <Upload className="size-3.5 shrink-0" />
                            {upload.isPending ? 'Subiendo…' : templateUrl ? 'Reemplazar' : 'Subir plantilla'}
                        </Label>
                        <input
                            id="qsd-template"
                            type="file"
                            accept={ALLOWED_TEMPLATE_EXTENSIONS}
                            className="hidden"
                            disabled={upload.isPending}
                            onChange={handleFileChange}
                        />
                        {templateFileName ? (
                            <span className="truncate text-sm text-muted-foreground">{templateFileName}</span>
                        ) : templateUrl && document ? (
                            <a
                                href={formatDownloadUrl(document.id)}
                                target="_blank"
                                rel="noreferrer"
                                className="flex items-center gap-1.5 text-sm text-primary underline-offset-2 hover:underline"
                            >
                                <Eye className="size-3.5 shrink-0" />
                                Ver plantilla actual
                            </a>
                        ) : (
                            <span className="text-sm text-muted-foreground">Sin plantilla</span>
                        )}
                    </div>
                </div>
                <label
                    htmlFor="qsd-required"
                    className="flex cursor-pointer items-start gap-3 rounded-lg border border-border p-3 transition-colors hover:bg-muted/40"
                >
                    <Checkbox
                        id="qsd-required"
                        checked={required}
                        onCheckedChange={(checked) => setRequired(checked === true)}
                    />
                    <div className="flex flex-col gap-0.5">
                        <span className="text-sm font-medium text-foreground">Obligatorio para aceptar la cotización</span>
                        <span className="text-xs text-muted-foreground">
                            Si está marcado, el cliente no podrá aceptar hasta subir este documento firmado.
                        </span>
                    </div>
                </label>
                <div className="flex flex-wrap justify-end gap-2">
                    <Button type="button" variant="ghost" onClick={onDone}>
                        Cancelar
                    </Button>
                    <Button type="submit" disabled={!canSave}>
                        {save.isPending ? 'Guardando…' : 'Guardar'}
                    </Button>
                </div>
            </form>
        </>
    );
}
