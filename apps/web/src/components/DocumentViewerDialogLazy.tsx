import { Suspense, lazy } from 'react';
import type { IDocument } from '@cyntler/react-doc-viewer';

const DocumentViewerDialogImpl = lazy(() =>
    import('./DocumentViewerDialog').then((m) => ({ default: m.DocumentViewerDialog })),
);

export function DocumentViewerDialog(props: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    documents: IDocument[];
}) {
    if (!props.open) return null;
    return (
        <Suspense fallback={null}>
            <DocumentViewerDialogImpl {...props} />
        </Suspense>
    );
}
