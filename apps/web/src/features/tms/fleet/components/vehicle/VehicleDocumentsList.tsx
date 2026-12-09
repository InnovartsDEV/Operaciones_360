import { useState } from 'react';
import type { VehicleDocumentType, VehicleDocumentView } from '@repo/shared';
import type { VehicleDocumentUploadInput } from '../../lib/vehicle-documents';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '../../../../../components/ui/alert-dialog';
import { VehicleDocumentRow } from './VehicleDocumentRow';
import { VehicleDocumentUploadDialog } from './VehicleDocumentUploadDialog';

export function VehicleDocumentsList({
    documents,
    fileUrl,
    onUpload,
    onDelete,
}: {
    documents: VehicleDocumentView[];
    fileUrl: (type: VehicleDocumentType) => string;
    onUpload?: (type: VehicleDocumentType, input: VehicleDocumentUploadInput) => Promise<unknown>;
    onDelete?: (type: VehicleDocumentType) => Promise<unknown>;
}) {
    const [uploading, setUploading] = useState<VehicleDocumentView | null>(null);
    const [deleteTarget, setDeleteTarget] = useState<VehicleDocumentView | null>(null);
    const [deleting, setDeleting] = useState(false);

    async function confirmDelete() {
        if (!deleteTarget || !onDelete) return;
        setDeleting(true);
        try {
            await onDelete(deleteTarget.type);
            setDeleteTarget(null);
        } catch {
            setDeleteTarget(null);
        } finally {
            setDeleting(false);
        }
    }

    return (
        <>
            <ul className="flex flex-col gap-3">
                {documents.map((document) => (
                    <VehicleDocumentRow
                        key={document.type}
                        document={document}
                        fileUrl={fileUrl(document.type)}
                        onUpload={onUpload ? () => setUploading(document) : undefined}
                        onDelete={onDelete ? () => setDeleteTarget(document) : undefined}
                        deleting={deleting && deleteTarget?.type === document.type}
                    />
                ))}
            </ul>

            {onUpload && (
                <VehicleDocumentUploadDialog
                    document={uploading}
                    onClose={() => setUploading(null)}
                    onSubmit={(input) => (uploading ? onUpload(uploading.type, input) : Promise.resolve())}
                />
            )}

            {onDelete && (
                <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && !deleting && setDeleteTarget(null)}>
                    <AlertDialogContent>
                        <AlertDialogHeader>
                            <AlertDialogTitle>¿Eliminar {deleteTarget?.label}?</AlertDialogTitle>
                            <AlertDialogDescription>
                                Se eliminará el archivo cargado y su fecha de vencimiento. El documento quedará como
                                sin cargar.
                            </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                            <AlertDialogCancel disabled={deleting}>Cancelar</AlertDialogCancel>
                            <AlertDialogAction
                                disabled={deleting}
                                onClick={(event) => {
                                    event.preventDefault();
                                    void confirmDelete();
                                }}
                            >
                                {deleting ? 'Eliminando…' : 'Eliminar'}
                            </AlertDialogAction>
                        </AlertDialogFooter>
                    </AlertDialogContent>
                </AlertDialog>
            )}
        </>
    );
}
