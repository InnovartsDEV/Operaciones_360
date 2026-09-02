import DocViewer, { DocViewerRenderers, type FileLoaderFunction, type IDocument } from '@cyntler/react-doc-viewer';
import '@cyntler/react-doc-viewer/dist/index.css';
import { AlertCircle, Download } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from './ui/dialog';

const documentLoadErrors = new Map<string, string>();
const DOCUMENT_LOAD_ERROR_EVENT = 'document-viewer:load-error';

function setDocumentLoadError(documentURI: string, message: string) {
    documentLoadErrors.set(documentURI, message);
    window.dispatchEvent(new CustomEvent(DOCUMENT_LOAD_ERROR_EVENT, { detail: documentURI }));
}

function useDocumentLoadError(documentURI?: string) {
    const [error, setError] = useState(documentURI ? documentLoadErrors.get(documentURI) : undefined);

    useEffect(() => {
        if (!documentURI) return;
        setError(documentLoadErrors.get(documentURI));
        const handler = (event: Event) => {
            if ((event as CustomEvent<string>).detail === documentURI) {
                setError(documentLoadErrors.get(documentURI));
            }
        };
        window.addEventListener(DOCUMENT_LOAD_ERROR_EVENT, handler);
        return () => window.removeEventListener(DOCUMENT_LOAD_ERROR_EVENT, handler);
    }, [documentURI]);

    return error;
}

const authenticatedFileLoader: FileLoaderFunction = ({ documentURI, signal, fileLoaderComplete, headers }) => {
    fetch(documentURI, { signal, headers, credentials: 'include' })
        .then((res) => {
            if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText}`);
            return res.blob();
        })
        .then((blob) => {
            const reader = new FileReader();
            reader.addEventListener('loadend', () => fileLoaderComplete(reader));
            reader.readAsDataURL(blob);
        })
        .catch((error) => {
            console.error('[DocumentViewer] failed to load', documentURI, error);
            setDocumentLoadError(documentURI, error instanceof Error ? error.message : 'Error desconocido');
            fileLoaderComplete();
        });
};

for (const renderer of DocViewerRenderers) {
    renderer.fileLoader = authenticatedFileLoader;
}

function DocumentLoadErrorFallback({ document, fileName, message }: { document?: IDocument; fileName?: string; message: string }) {
    return (
        <div className="flex flex-col items-center gap-3 p-10 text-center text-sm text-muted-foreground">
            <AlertCircle className="size-6 text-destructive" />
            <p>
                No se pudo cargar el documento.
                <br />
                <span className="text-xs">{message}</span>
            </p>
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

function LoadingOrErrorRenderer({ document, fileName }: { document?: IDocument; fileName?: string }) {
    const error = useDocumentLoadError(document?.uri);
    if (error) {
        return <DocumentLoadErrorFallback document={document} fileName={fileName} message={error} />;
    }
    return <div className="flex items-center justify-center p-10 text-sm text-muted-foreground">Cargando documento…</div>;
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
                                loadingRenderer: { overrideComponent: LoadingOrErrorRenderer, showLoadingTimeout: false },
                            }}
                            style={{ height: '100%' }}
                        />
                    )}
                </div>
            </DialogContent>
        </Dialog>
    );
}
