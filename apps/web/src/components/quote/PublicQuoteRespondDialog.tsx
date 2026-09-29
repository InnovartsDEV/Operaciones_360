import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import type { PublicQuoteRespond, WasteRequest } from '@repo/shared';
import { AlertCircle } from 'lucide-react';
import { apiClient, ApiError } from '../../lib/api-client';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '../ui/dialog';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { Textarea } from '../ui/textarea';
import { Checkbox } from '../ui/checkbox';
import { Alert, AlertDescription } from '../ui/alert';

type Decision = 'ACEPTADA_CLIENTE' | 'RECHAZADA_CLIENTE';

export function PublicQuoteRespondDialog({
    open,
    onOpenChange,
    token,
    decision,
    folio,
    onSuccess,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    token: string;
    decision: Decision;
    folio: string;
    onSuccess: () => void;
}) {
    const [step, setStep] = useState<'email' | 'confirm'>('email');
    const [email, setEmail] = useState('');
    const [declaredName, setDeclaredName] = useState('');
    const [reason, setReason] = useState('');
    const [agreed, setAgreed] = useState(false);

    const isReject = decision === 'RECHAZADA_CLIENTE';
    const actionLabel = isReject ? 'rechazo' : 'aceptación';

    function reset() {
        setStep('email');
        setEmail('');
        setDeclaredName('');
        setReason('');
        setAgreed(false);
        respond.reset();
        verifyEmail.reset();
    }

    const respond = useMutation({
        mutationFn: () =>
            apiClient.post<WasteRequest>(`/api/public/quotes/${token}/respond`, {
                decision,
                reason: isReject ? reason.trim() : undefined,
                declaredName: declaredName.trim(),
                confirmedEmail: email.trim(),
            } satisfies PublicQuoteRespond),
        onSuccess: () => {
            onOpenChange(false);
            reset();
            onSuccess();
        },
    });

    const verifyEmail = useMutation({
        mutationFn: (confirmedEmail: string) =>
            apiClient.post<{ ok: boolean }>(`/api/public/quotes/${token}/verify-email`, {
                confirmedEmail,
            }),
        onSuccess: () => setStep('confirm'),
    });

    const canContinue = /\S+@\S+\.\S+/.test(email.trim());
    const canConfirm = declaredName.trim().length > 0 && agreed && (!isReject || reason.trim().length > 0);

    function handleContinue() {
        if (!canContinue || verifyEmail.isPending) return;
        verifyEmail.mutate(email.trim());
    }

    function handleEmailChange(value: string) {
        setEmail(value);
        verifyEmail.reset();
    }

    const emailError =
        verifyEmail.error
            ? ((verifyEmail.error as ApiError).message ?? 'El correo no coincide con el registrado en la solicitud.')
            : null;

    return (
        <Dialog
            open={open}
            onOpenChange={(next) => {
                onOpenChange(next);
                if (!next) reset();
            }}
        >
            <DialogContent className="sm:max-w-[40rem]">
                <DialogHeader>
                    <DialogTitle>{isReject ? 'Rechazar cotización' : 'Aceptar cotización'}</DialogTitle>
                    <DialogDescription>
                        Solicitud {folio}
                        {step === 'email'
                            ? ' — confirma tu correo para continuar.'
                            : ' — revisa y confirma tu decisión.'}
                    </DialogDescription>
                </DialogHeader>

                {respond.error && (
                    <Alert variant="destructive">
                        <AlertCircle />
                        <AlertDescription>
                            {(respond.error as ApiError).message ?? 'No se pudo registrar tu respuesta.'}
                        </AlertDescription>
                    </Alert>
                )}

                {step === 'email' && (
                    <div className="grid gap-2">
                        <Label htmlFor="pq-email">Correo con el que solicitaste el servicio</Label>
                        <Input
                            id="pq-email"
                            type="email"
                            autoFocus
                            value={email}
                            onChange={(e) => handleEmailChange(e.target.value)}
                            placeholder="tu@correo.com"
                            aria-invalid={!!emailError}
                        />
                        {emailError && (
                            <p className="text-sm text-destructive">{emailError}</p>
                        )}
                    </div>
                )}

                {step === 'confirm' && (
                    <div className="grid gap-4">
                        <div className="grid gap-2">
                            <Label htmlFor="pq-name">Nombre de quien autoriza</Label>
                            <Input
                                id="pq-name"
                                value={declaredName}
                                onChange={(e) => setDeclaredName(e.target.value)}
                                placeholder="Tu nombre completo"
                            />
                        </div>
                        {isReject && (
                            <div className="grid gap-2">
                                <Label htmlFor="pq-reason">Motivo del rechazo</Label>
                                <Textarea
                                    id="pq-reason"
                                    value={reason}
                                    onChange={(e) => setReason(e.target.value)}
                                    placeholder="Cuéntanos por qué no aceptas la cotización"
                                    required
                                />
                            </div>
                        )}
                        <label htmlFor="pq-agree" className="flex cursor-pointer items-start gap-2 text-sm">
                            <Checkbox
                                id="pq-agree"
                                checked={agreed}
                                onCheckedChange={(checked) => setAgreed(checked === true)}
                            />
                            <span>
                                Declaro que soy <strong>{declaredName.trim() || '[nombre]'}</strong> y autorizo el{' '}
                                {actionLabel} de esta cotización.
                            </span>
                        </label>
                    </div>
                )}

                <DialogFooter>
                    {step === 'email' && (
                        <>
                            <Button variant="ghost" onClick={() => onOpenChange(false)}>
                                Cancelar
                            </Button>
                            <Button
                                disabled={!canContinue || verifyEmail.isPending}
                                onClick={handleContinue}
                            >
                                {verifyEmail.isPending ? 'Verificando…' : 'Continuar'}
                            </Button>
                        </>
                    )}
                    {step === 'confirm' && (
                        <>
                            <Button variant="ghost" onClick={() => setStep('email')} disabled={respond.isPending}>
                                Atrás
                            </Button>
                            <Button
                                variant={isReject ? 'destructive' : 'default'}
                                disabled={!canConfirm || respond.isPending}
                                onClick={() => respond.mutate()}
                            >
                                {respond.isPending
                                    ? 'Enviando…'
                                    : isReject
                                      ? 'Confirmar rechazo'
                                      : 'Confirmar aceptación'}
                            </Button>
                        </>
                    )}
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
