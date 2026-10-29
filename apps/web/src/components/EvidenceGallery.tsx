import { useState } from 'react';
import type { CollectionEvidencePhoto } from '@repo/shared';
import { Download, Eye } from 'lucide-react';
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
    const [downloadingIndex, setDownloadingIndex] = useState<number | null>(null);
    const current = openIndex === null ? null : (photos[openIndex] ?? null);
    const downloading = downloadingIndex !== null;

    async function download(index: number) {
        const photo = photos[index];
        if (!photo) return;
        setDownloadingIndex(index);
        try {
            await downloadEvidencePhoto(
                photoUrl(photo.id),
                evidenceFilename(filenameBase, index + 1, photo.mimeType),
            );
        } catch (error) {
            toast.error(error instanceof Error ? error.message : 'No se pudo descargar la evidencia.');
        } finally {
            setDownloadingIndex(null);
        }
    }

    return (
        <>
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {photos.map((photo, index) => (
                    <li
                        key={photo.id}
                        className="flex flex-col gap-2 rounded-lg border border-border p-2 transition-colors hover:border-primary/30"
                    >
                        <button
                            type="button"
                            onClick={() => setOpenIndex(index)}
                            className="group relative block overflow-hidden rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            aria-label={`Ver evidencia ${index + 1} de ${photos.length}`}
                        >
                            <img
                                src={photoUrl(photo.id)}
                                alt={`Evidencia ${index + 1} de la recolección`}
                                loading="lazy"
                                className="aspect-[4/3] w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                            />
                            <span
                                className="absolute inset-0 flex items-center justify-center bg-foreground/40 opacity-0 transition-opacity group-hover:opacity-100"
                                aria-hidden="true"
                            >
                                <span className="flex size-9 items-center justify-center rounded-full bg-background/90 text-foreground shadow-sm">
                                    <Eye className="size-4" />
                                </span>
                            </span>
                        </button>
                        <div className="flex items-center gap-2">
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="flex-1"
                                onClick={() => setOpenIndex(index)}
                            >
                                <Eye />
                                Ver
                            </Button>
                            <Button
                                type="button"
                                variant="ghost"
                                size="icon-sm"
                                disabled={downloading}
                                onClick={() => void download(index)}
                                aria-label={`Descargar evidencia ${index + 1}`}
                            >
                                <Download className="size-4" />
                            </Button>
                        </div>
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
                        <Button
                            type="button"
                            variant="outline"
                            disabled={downloading}
                            onClick={() => openIndex !== null && void download(openIndex)}
                        >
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
