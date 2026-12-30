import { useCallback, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { WasteRequestDocument, WasteRequestDraftCreated } from '@repo/shared';

export function useWasteRequestDraft(
    subjectKey: string,
    enabled: boolean,
    onCreateDraft: () => Promise<WasteRequestDraftCreated>,
    onUploadDraftDocument: (
        draftId: string,
        documentKind: string,
        file: File,
    ) => Promise<WasteRequestDocument>,
    onDeleteDraftDocument: (draftId: string, documentId: string) => Promise<void>,
) {
    const [uploadsByDraft, setUploadsByDraft] = useState<
        Record<string, Record<string, WasteRequestDocument>>
    >({});

    const query = useQuery({
        queryKey: ['waste-request-draft', subjectKey],
        queryFn: () => onCreateDraft(),
        enabled: enabled && subjectKey.length > 0,
        staleTime: Infinity,
        gcTime: Infinity,
        refetchOnWindowFocus: false,
        retry: false,
    });

    const draft = query.data ?? null;
    const uploaded = draft ? (uploadsByDraft[draft.id] ?? {}) : {};

    const upload = useCallback(
        async (documentKind: string, file: File) => {
            if (!draft) throw new Error('Borrador no listo.');
            const doc = await onUploadDraftDocument(draft.id, documentKind, file);
            setUploadsByDraft((prev) => ({
                ...prev,
                [draft.id]: { ...(prev[draft.id] ?? {}), [documentKind]: doc },
            }));
            return doc;
        },
        [draft, onUploadDraftDocument],
    );

    const remove = useCallback(
        async (documentKind: string) => {
            if (!draft) throw new Error('Borrador no listo.');
            const current = uploadsByDraft[draft.id]?.[documentKind];
            if (!current) return;
            await onDeleteDraftDocument(draft.id, current.id);
            setUploadsByDraft((prev) => {
                const next = { ...(prev[draft.id] ?? {}) };
                delete next[documentKind];
                return { ...prev, [draft.id]: next };
            });
        },
        [draft, uploadsByDraft, onDeleteDraftDocument],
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
        remove,
    };
}
