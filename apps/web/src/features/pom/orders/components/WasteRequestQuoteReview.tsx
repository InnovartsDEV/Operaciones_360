import { useState } from 'react';
import { AlertCircle, ArrowLeft, Download, ExternalLink, Info, Send } from 'lucide-react';
import type { WasteRequest } from '@repo/shared';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { Button } from '../../../../components/ui/button';
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../../../components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../../../../components/ui/tabs';

export type QuotePreviewFile = {
    templateCode: string;
    label: string;
    url: string;
};

export function WasteRequestQuoteReview({
    wasteRequest,
    files,
    sending,
    sendError,
    disabled,
    onBack,
    onSend,
}: {
    wasteRequest: WasteRequest;
    files: QuotePreviewFile[];
    sending: boolean;
    sendError: string | null;
    disabled: boolean;
    onBack: () => void;
    onSend: () => void;
}) {
    const [active, setActive] = useState(files[0]?.templateCode ?? '');
    const current = files.find((file) => file.templateCode === active) ?? files[0];
    const fileName = (file: QuotePreviewFile) =>
        `${file.label.normalize('NFD').replace(/[̀-ͯ]/g, '')}-${wasteRequest.folio}-vista-previa.pdf`;

    return (
        <>
            <DialogHeader className="shrink-0 gap-1 border-b px-4 pt-4 pr-12 pb-3">
                <DialogTitle>Revisar cotización</DialogTitle>
                <DialogDescription className="text-sm text-muted-foreground">
                    Folio {wasteRequest.folio} — revisa los documentos antes de enviarlos. El
                    cliente solo los recibe cuando pulses Enviar al cliente.
                </DialogDescription>
            </DialogHeader>
            <Tabs value={active} onValueChange={setActive} className="flex min-h-0 flex-1 flex-col gap-0">
                <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b px-4 py-2">
                    <TabsList>
                        {files.map((file) => (
                            <TabsTrigger key={file.templateCode} value={file.templateCode}>
                                {file.label}
                            </TabsTrigger>
                        ))}
                    </TabsList>
                    <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Info className="size-3.5" />
                        Vista previa: el consecutivo se asigna al enviar.
                    </span>
                    {current && (
                        <div className="flex gap-2">
                            <Button asChild variant="outline" size="sm">
                                <a href={current.url} target="_blank" rel="noreferrer">
                                    <ExternalLink />
                                    Abrir
                                </a>
                            </Button>
                            <Button asChild variant="outline" size="sm">
                                <a href={current.url} download={fileName(current)}>
                                    <Download />
                                    Descargar
                                </a>
                            </Button>
                        </div>
                    )}
                </div>
                {sendError && (
                    <div className="shrink-0 border-b px-4 py-3">
                        <Alert variant="destructive">
                            <AlertCircle />
                            <AlertDescription>{sendError}</AlertDescription>
                        </Alert>
                    </div>
                )}
                {files.map((file) => (
                    <TabsContent
                        key={file.templateCode}
                        value={file.templateCode}
                        className="flex min-h-0 flex-1 flex-col bg-muted data-[state=inactive]:hidden"
                    >
                        <iframe
                            title={`Vista previa de ${file.label}`}
                            src={file.url}
                            className="min-h-[50svh] w-full flex-1 border-0"
                        />
                    </TabsContent>
                ))}
            </Tabs>
            <DialogFooter className="mx-0 mb-0 shrink-0 rounded-none pb-[max(1rem,env(safe-area-inset-bottom))] sm:rounded-b-xl">
                <Button type="button" variant="ghost" onClick={onBack} disabled={sending}>
                    <ArrowLeft />
                    Volver a editar
                </Button>
                <Button type="button" onClick={onSend} disabled={sending || disabled}>
                    <Send />
                    {sending ? 'Enviando…' : 'Enviar al cliente'}
                </Button>
            </DialogFooter>
        </>
    );
}
