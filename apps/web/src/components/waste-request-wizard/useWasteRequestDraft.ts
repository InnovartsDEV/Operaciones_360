import { useCallback, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { WasteRequestDocument, WasteRequestDraftCreated } from '@repo/shared';

export function useWasteRequestDraft(
    documentNumber: string,
    enabled: boolean,
    onCreateDraft: (documentNumber: string) => Promise<WasteRequestDraftCreated>,
    onUploadDraftDocument: (
        draftId: string,
        documentKind: string,
        file: File,
        token: string,
    ) => Promise<WasteRequestDocument>,
) {
    const trimmed = documentNumber.trim();
    // Key uploads by draft id so a new draft automatically drops stale files.
    const [uploadsByDraft, setUploadsByDraft] = useState<
        Record<string, Record<string, WasteRequestDocument>>
    >({});

    const query = useQuery({
        queryKey: ['waste-request-draft', trimmed],
        queryFn: () => onCreateDraft(trimmed),
        enabled: enabled && trimmed.length > 0,
        staleTime: Infinity,
        retry: false,
    });

    const draft = enabled ? (query.data ?? null) : null;
    const uploaded = draft ? (uploadsByDraft[draft.id] ?? {}) : {};

    const upload = useCallback(
        async (documentKind: string, file: File) => {
            if (!draft) throw new Error('Borrador no listo.');
            const doc = await onUploadDraftDocument(
                draft.id,
                documentKind,
                file,
                draft.token,
            );
            setUploadsByDraft((prev) => ({
                ...prev,
                [draft.id]: { ...(prev[draft.id] ?? {}), [documentKind]: doc },
            }));
            return doc;
        },
        [draft, onUploadDraftDocument],
    );

    return {
        draft,
        uploaded,
        isCreating: enabled && query.isFetching,
        error:
            enabled && query.error
                ? ((query.error as Error).message ?? 'No se pudo crear el borrador.')
                : null,
        upload,
    };
}
