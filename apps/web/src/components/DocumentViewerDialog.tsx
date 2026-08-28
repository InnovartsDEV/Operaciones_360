import DocViewer, { DocViewerRenderers, type FileLoaderFunction, type IDocument } from '@cyntler/react-doc-viewer';
import '@cyntler/react-doc-viewer/dist/index.css';
import { Download } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from './ui/dialog';

const authenticatedFileLoader: FileLoaderFunction = ({ documentURI, signal, fileLoaderComplete, headers }) => {
    fetch(documentURI, { signal, headers, credentials: 'include' })
        .then((res) => res.blob())
        .then((blob) => {
            const reader = new FileReader();
            reader.addEventListener('loadend', () => fileLoaderComplete(reader));
            reader.readAsDataURL(blob);
        })
        .catch(() => fileLoaderComplete());
};

for (const renderer of DocViewerRenderers) {
    renderer.fileLoader = authenticatedFileLoader;
}

function NoRendererFallback({ document, fileName }: { document?: IDocument; fileName?: string }) {
    return (
        <div className="flex flex-col items-center gap-3 p-10 text-center text-sm text-muted-foreground">
            <p>No hay una vista previa disponible para este tipo de archivo.</p>
            {document?.uri && (
                <a
                    href={document.uri}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-input px-3 py-1.5 font-medium text-foreground hover:bg-accent"
                >
                    <Download className="size-3.5" />
                    Descargar {fileName ?? ''}
                </a>
            )}
        </div>
    );
}

export function DocumentViewerDialog({
    open,
    onOpenChange,
    documents,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    documents: IDocument[];
}) {
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="flex h-[92vh] w-[95vw] max-w-6xl flex-col p-0 sm:max-w-6xl">
                <DialogHeader className="p-4 pb-0">
                    <DialogTitle>{documents[0]?.fileName ?? 'Documento'}</DialogTitle>
                </DialogHeader>
                <div className="min-h-0 flex-1 overflow-y-auto rounded-b-xl">
                    {open && (
                        <DocViewer
                            documents={documents}
                            pluginRenderers={DocViewerRenderers}
                            config={{
                                header: { disableHeader: true, disableFileName: true },
                                noRenderer: { overrideComponent: NoRendererFallback },
                            }}
                            style={{ height: '100%' }}
                        />
                    )}
                </div>
            </DialogContent>
        </Dialog>
    );
}
