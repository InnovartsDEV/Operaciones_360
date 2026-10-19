import { useState } from 'react';
import type { CollectionEvidencePhoto } from '@repo/shared';
import { Download } from 'lucide-react';
import { toast } from 'sonner';
import { downloadEvidencePhoto, evidenceFilename } from '../lib/collection-evidence';
import { Button } from './ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from './ui/dialog';

type EvidenceGalleryProps = {
    photos: CollectionEvidencePhoto[];
    photoUrl: (photoId: string) => string;
    filenameBase: string;
};

export function EvidenceGallery({ photos, photoUrl, filenameBase }: EvidenceGalleryProps) {
    const [openIndex, setOpenIndex] = useState<number | null>(null);
    const [downloading, setDownloading] = useState(false);
    const current = openIndex === null ? null : (photos[openIndex] ?? null);

    async function handleDownload() {
        if (!current || openIndex === null) return;
        setDownloading(true);
        try {
            await downloadEvidencePhoto(
                photoUrl(current.id),
                evidenceFilename(filenameBase, openIndex + 1, current.mimeType),
            );
        } catch (error) {
            toast.error(error instanceof Error ? error.message : 'No se pudo descargar la evidencia.');
        } finally {
            setDownloading(false);
        }
    }

    return (
        <>
            <ul className="flex flex-wrap gap-2">
                {photos.map((photo, index) => (
                    <li key={photo.id}>
                        <button
                            type="button"
                            onClick={() => setOpenIndex(index)}
                            className="block rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            aria-label={`Ver evidencia ${index + 1} de ${photos.length}`}
                        >
                            <img
                                src={photoUrl(photo.id)}
                                alt={`Evidencia ${index + 1} de la recolección`}
                                loading="lazy"
                                className="size-20 rounded-md border border-border object-cover"
                            />
                        </button>
                    </li>
                ))}
            </ul>
            <Dialog open={current !== null} onOpenChange={(open) => !open && setOpenIndex(null)}>
                <DialogContent className="sm:max-w-3xl">
                    <DialogHeader>
                        <DialogTitle>Evidencia de la recolección</DialogTitle>
                        <DialogDescription>
                            {openIndex !== null ? `Imagen ${openIndex + 1} de ${photos.length}` : ''}
                        </DialogDescription>
                    </DialogHeader>
                    {current && (
                        <img
                            src={photoUrl(current.id)}
                            alt={`Evidencia ${(openIndex ?? 0) + 1} de la recolección`}
                            className="max-h-[65vh] w-full rounded-md border border-border object-contain"
                        />
                    )}
                    <DialogFooter>
                        <Button type="button" variant="outline" disabled={downloading} onClick={() => void handleDownload()}>
                            <Download data-icon="inline-start" />
                            Descargar
                        </Button>
                        <Button type="button" variant="outline" onClick={() => setOpenIndex(null)}>
                            Cerrar
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}
