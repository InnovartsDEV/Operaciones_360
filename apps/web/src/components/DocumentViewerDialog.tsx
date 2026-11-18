import DocViewer, {
    DocViewerRenderers,
    MSDocRenderer,
    type DocRenderer,
    type DocRendererProps,
    type FileLoaderFunction,
    type IDocument,
} from '@cyntler/react-doc-viewer';
import '@cyntler/react-doc-viewer/dist/index.css';
import { renderAsync } from 'docx-preview';
import { AlertCircle, Download } from 'lucide-react';
import pdfWorkerUrl from 'pdfjs-dist-doc-viewer/build/pdf.worker.min.mjs?url';
import { useEffect, useRef, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from './ui/dialog';

const DOC_VIEWER_PDFJS_VERSION = '4.3.136';

const docViewerPdfjs = (
    globalThis as { pdfjsLib?: { version?: string; GlobalWorkerOptions?: { workerSrc: string } } }
).pdfjsLib;
if (docViewerPdfjs?.GlobalWorkerOptions && docViewerPdfjs.version === DOC_VIEWER_PDFJS_VERSION) {
    docViewerPdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
}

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

const DocxRenderer: DocRenderer = ({ mainState: { currentDocument } }: DocRendererProps) => {
    const styleContainerRef = useRef<HTMLDivElement>(null);
    const bodyContainerRef = useRef<HTMLDivElement>(null);
    const [status, setStatus] = useState<'loading' | 'error' | 'success'>('loading');
    const [errorMessage, setErrorMessage] = useState('');

    useEffect(() => {
        let cancelled = false;
        setStatus('loading');

        async function run() {
            if (!currentDocument || typeof currentDocument.fileData !== 'string') return;
            if (styleContainerRef.current) styleContainerRef.current.innerHTML = '';
            if (bodyContainerRef.current) bodyContainerRef.current.innerHTML = '';
            try {
                const blob = await fetch(currentDocument.fileData).then((res) => res.blob());
                if (cancelled || !bodyContainerRef.current) return;
                await renderAsync(blob, bodyContainerRef.current, styleContainerRef.current ?? undefined, {
                    className: 'docx',
                    inWrapper: true,
                    breakPages: true,
                    ignoreLastRenderedPageBreak: true,
                });
                if (cancelled) return;
                setStatus('success');
            } catch (error) {
                if (cancelled) return;
                const message = error instanceof Error ? error.message : 'Error desconocido';
                if (currentDocument) setDocumentLoadError(currentDocument.uri, message);
                setErrorMessage(message);
                setStatus('error');
            }
        }

        run();
        return () => {
            cancelled = true;
        };
    }, [currentDocument?.uri, currentDocument?.fileData]);

    if (status === 'error') {
        return <DocumentLoadErrorFallback document={currentDocument} fileName={currentDocument?.fileName} message={errorMessage} />;
    }

    return (
        <div className="relative min-h-full">
            {status === 'loading' && (
                <div className="flex items-center justify-center p-10 text-sm text-muted-foreground">Cargando documento…</div>
            )}
            <div ref={styleContainerRef} />
            <div
                ref={bodyContainerRef}
                className={status === 'success' ? 'mx-auto w-max max-w-none px-4 py-6 md:w-auto md:max-w-4xl' : 'hidden'}
            />
        </div>
    );
};
DocxRenderer.fileTypes = ['docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
DocxRenderer.weight = 1;

const pluginRenderers = [...DocViewerRenderers.filter((renderer) => renderer !== MSDocRenderer), DocxRenderer];

for (const renderer of pluginRenderers) {
    renderer.fileLoader = authenticatedFileLoader;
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
                <div className="min-h-0 flex-1 overflow-auto rounded-b-xl">
                    {open && (
                        <DocViewer
                            documents={documents}
                            pluginRenderers={pluginRenderers}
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
