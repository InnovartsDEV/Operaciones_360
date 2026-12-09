import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
    DRIVER_COLLECTION_PHOTO_MAX_BYTES,
    DRIVER_COLLECTION_PHOTO_MAX_COUNT,
    DRIVER_COLLECTION_PHOTO_MIME_TYPES,
} from '@repo/shared';
import { Camera, ImagePlus, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '../../../../components/ui/button';

const ACCEPT = DRIVER_COLLECTION_PHOTO_MIME_TYPES.join(',');
const ALLOWED_TYPES: readonly string[] = DRIVER_COLLECTION_PHOTO_MIME_TYPES;
const EXTENSION_TYPES: Record<string, string> = {
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    webp: 'image/webp',
};
const MAX_MB = DRIVER_COLLECTION_PHOTO_MAX_BYTES / (1024 * 1024);

function resolveType(file: File) {
    if (file.type) return file.type;
    const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
    return EXTENSION_TYPES[extension] ?? '';
}

function rejectionReason(file: File) {
    if (!ALLOWED_TYPES.includes(resolveType(file))) return 'solo se permiten imágenes JPG, PNG o WebP.';
    if (file.size > DRIVER_COLLECTION_PHOTO_MAX_BYTES) return `supera el tamaño máximo de ${MAX_MB} MB.`;
    return null;
}

function EvidenceThumbnail({ file, url, onRemove }: { file: File; url: string | undefined; onRemove: () => void }) {
    return (
        <li className="relative aspect-square overflow-hidden rounded-lg border border-border bg-muted">
            {url && <img src={url} alt={file.name} className="size-full object-cover" />}
            <Button
                type="button"
                variant="secondary"
                size="icon-sm"
                aria-label={`Quitar ${file.name}`}
                className="absolute top-1 right-1 size-7 rounded-full shadow-sm"
                onClick={onRemove}
            >
                <X />
            </Button>
        </li>
    );
}

export function EvidenceUploader({
    files,
    onChange,
    disabled = false,
    labelId,
}: {
    files: File[];
    onChange: (files: File[]) => void;
    disabled?: boolean;
    labelId?: string;
}) {
    const galleryRef = useRef<HTMLInputElement>(null);
    const cameraRef = useRef<HTMLInputElement>(null);
    const [errors, setErrors] = useState<string[]>([]);
    const [urls, setUrls] = useState<Map<File, string>>(() => new Map());
    const urlsRef = useRef(urls);

    useEffect(() => {
        urlsRef.current = urls;
    }, [urls]);

    useEffect(() => {
        return () => {
            urlsRef.current.forEach((url) => URL.revokeObjectURL(url));
        };
    }, []);

    const remaining = DRIVER_COLLECTION_PHOTO_MAX_COUNT - files.length;
    const isFull = remaining <= 0;

    function handleSelected(event: ChangeEvent<HTMLInputElement>) {
        const selected = Array.from(event.target.files ?? []);
        event.target.value = '';
        if (selected.length === 0) return;

        const nextErrors: string[] = [];
        const accepted: File[] = [];
        for (const file of selected) {
            const reason = rejectionReason(file);
            if (reason) nextErrors.push(`"${file.name}": ${reason}`);
            else accepted.push(file);
        }
        const room = Math.max(remaining, 0);
        if (accepted.length > room) {
            nextErrors.push(
                `Solo puedes adjuntar ${DRIVER_COLLECTION_PHOTO_MAX_COUNT} evidencias; se omitieron ${accepted.length - room}.`,
            );
        }
        setErrors(nextErrors);
        const added = accepted.slice(0, room);
        if (added.length === 0) return;
        const addedUrls = added.map((file) => [file, URL.createObjectURL(file)] as const);
        setUrls((prev) => new Map([...prev, ...addedUrls]));
        onChange([...files, ...added]);
    }

    function handleRemove(index: number) {
        setErrors([]);
        const removed = files[index];
        const removedUrl = urls.get(removed);
        if (removedUrl) URL.revokeObjectURL(removedUrl);
        setUrls((prev) => {
            const next = new Map(prev);
            next.delete(removed);
            return next;
        });
        onChange(files.filter((_, i) => i !== index));
    }

    return (
        <div className="grid min-w-0 gap-3" role="group" aria-labelledby={labelId}>
            <input
                ref={galleryRef}
                type="file"
                accept={ACCEPT}
                multiple
                hidden
                tabIndex={-1}
                onChange={handleSelected}
            />
            <input
                ref={cameraRef}
                type="file"
                accept={ACCEPT}
                capture="environment"
                hidden
                tabIndex={-1}
                onChange={handleSelected}
            />
            <div
                className={cn(
                    'grid gap-2 rounded-lg border border-dashed p-3 min-[360px]:grid-cols-2',
                    isFull ? 'border-border bg-muted/40' : 'border-input',
                )}
            >
                <Button
                    type="button"
                    variant="outline"
                    className="h-auto min-h-11 w-full"
                    disabled={disabled || isFull}
                    onClick={() => cameraRef.current?.click()}
                >
                    <Camera />
                    Tomar foto
                </Button>
                <Button
                    type="button"
                    variant="outline"
                    className="h-auto min-h-11 w-full"
                    disabled={disabled || isFull}
                    onClick={() => galleryRef.current?.click()}
                >
                    <ImagePlus />
                    Elegir de la galería
                </Button>
                <p className="text-xs text-muted-foreground min-[360px]:col-span-2">
                    JPG, PNG o WebP · máximo {MAX_MB} MB por imagen ·{' '}
                    <span className="font-medium tabular-nums text-foreground">
                        {files.length}/{DRIVER_COLLECTION_PHOTO_MAX_COUNT}
                    </span>{' '}
                    evidencias
                </p>
            </div>
            {errors.length > 0 && (
                <ul role="alert" className="grid gap-1 text-xs text-destructive">
                    {errors.map((message) => (
                        <li key={message}>{message}</li>
                    ))}
                </ul>
            )}
            {files.length > 0 && (
                <ul className="grid grid-cols-3 gap-2 min-[480px]:grid-cols-4">
                    {files.map((file, index) => (
                        <EvidenceThumbnail
                            key={`${file.name}-${file.size}-${file.lastModified}-${index}`}
                            file={file}
                            url={urls.get(file)}
                            onRemove={() => handleRemove(index)}
                        />
                    ))}
                </ul>
            )}
        </div>
    );
}
