import { useState, type FormEvent } from 'react';
import type { VehicleDocumentView } from '@repo/shared';
import { AlertCircle } from 'lucide-react';
import type { ApiError } from '../../../../../lib/api-client';
import {
    VEHICLE_DOCUMENT_ACCEPT,
    validateVehicleDocumentFile,
    type VehicleDocumentUploadInput,
} from '../../lib/vehicle-documents';
import { Alert, AlertDescription } from '../../../../../components/ui/alert';
import { Button } from '../../../../../components/ui/button';
import { DatePicker } from '../../../../../components/ui/date-picker';
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../../../../components/ui/dialog';
import { ResponsiveDialog, ResponsiveDialogContent } from '@/components/responsive-dialog';
import { Input } from '../../../../../components/ui/input';
import { Label } from '../../../../../components/ui/label';

export function VehicleDocumentUploadDialog({
    document,
    onClose,
    onSubmit,
}: {
    document: VehicleDocumentView | null;
    onClose: () => void;
    onSubmit: (input: VehicleDocumentUploadInput) => Promise<unknown>;
}) {
    return (
        <ResponsiveDialog open={!!document} onOpenChange={(open) => !open && onClose()}>
            <ResponsiveDialogContent size="form">
                {document && (
                    <VehicleDocumentUploadForm
                        key={document.type}
                        document={document}
                        onClose={onClose}
                        onSubmit={onSubmit}
                    />
                )}
            </ResponsiveDialogContent>
        </ResponsiveDialog>
    );
}

function VehicleDocumentUploadForm({
    document,
    onClose,
    onSubmit,
}: {
    document: VehicleDocumentView;
    onClose: () => void;
    onSubmit: (input: VehicleDocumentUploadInput) => Promise<unknown>;
}) {
    const [file, setFile] = useState<File | null>(null);
    const [expiresAt, setExpiresAt] = useState<string | null>(document.expiresAt);
    const [fileError, setFileError] = useState<string | null>(null);
    const [submitError, setSubmitError] = useState<string | null>(null);
    const [pending, setPending] = useState(false);

    const inputId = `vehicle-document-file-${document.type}`;
    const dateId = `vehicle-document-expiry-${document.type}`;
    const requiresExpiry = document.requiresExpiry !== false;
    const canSubmit = !!file && !fileError && (!requiresExpiry || !!expiresAt) && !pending;

    function handleFile(next: File | null) {
        setFile(next);
        setSubmitError(null);
        setFileError(next ? validateVehicleDocumentFile(next) : null);
    }

    async function handleSubmit(event: FormEvent) {
        event.preventDefault();
        if (!file || (requiresExpiry && !expiresAt) || fileError) return;
        setPending(true);
        setSubmitError(null);
        try {
            await onSubmit({ file, expiresAt: requiresExpiry ? expiresAt : expiresAt || null });
            onClose();
        } catch (error) {
            setSubmitError((error as ApiError).message ?? 'No se pudo cargar el documento.');
        } finally {
            setPending(false);
        }
    }

    return (
        <>
            <DialogHeader>
                <DialogTitle>{document.hasFile ? 'Reemplazar' : 'Cargar'} {document.label}</DialogTitle>
                <DialogDescription>
                    Adjunta el documento vigente (PDF, JPG o PNG, máximo 10 MB)
                    {requiresExpiry ? ' e indica su fecha de vencimiento.' : '.'}
                </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                {submitError && (
                    <Alert variant="destructive">
                        <AlertCircle />
                        <AlertDescription>{submitError}</AlertDescription>
                    </Alert>
                )}
                <div className="grid gap-2">
                    <Label htmlFor={inputId}>Archivo</Label>
                    <Input
                        id={inputId}
                        type="file"
                        accept={VEHICLE_DOCUMENT_ACCEPT}
                        aria-invalid={!!fileError}
                        aria-describedby={fileError ? `${inputId}-error` : undefined}
                        onChange={(e) => handleFile(e.target.files?.[0] ?? null)}
                    />
                    {fileError && (
                        <p id={`${inputId}-error`} className="text-xs text-destructive">
                            {fileError}
                        </p>
                    )}
                </div>
                <div className="grid gap-2">
                    <Label htmlFor={dateId}>Fecha de vencimiento{requiresExpiry ? '' : ' (opcional)'}</Label>
                    <DatePicker id={dateId} value={expiresAt} onChange={setExpiresAt} />
                </div>
                <DialogFooter>
                    <Button type="button" variant="ghost" onClick={onClose} disabled={pending}>
                        Cancelar
                    </Button>
                    <Button type="submit" disabled={!canSubmit}>
                        {pending ? 'Guardando…' : 'Guardar documento'}
                    </Button>
                </DialogFooter>
            </form>
        </>
    );
}
