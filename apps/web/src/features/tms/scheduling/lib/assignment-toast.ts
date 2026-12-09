import { toast } from 'sonner';
import type { AssignmentNotificationSummary } from '@repo/shared';

function describeRecipients(notification: AssignmentNotificationSummary): string {
    const names = notification.recipients
        .filter((r) => r.sent)
        .map((r) => (r.role ? `${r.name} (${r.role})` : r.name));
    return names.length > 0 ? `Se notificó a ${names.join(', ')}.` : '';
}

export function assignmentToast(message: string, notification?: AssignmentNotificationSummary): void {
    if (!notification || (notification.notified === 0 && notification.failed === 0 && notification.skipped.length === 0)) {
        toast.success(message);
        return;
    }

    const skippedNote = notification.skipped.length > 0 ? `Sin correo: ${notification.skipped.join(', ')}.` : '';

    if (notification.failed > 0) {
        const failedNames = notification.recipients
            .filter((r) => !r.sent)
            .map((r) => r.name);
        const description = [`No se pudo notificar a: ${failedNames.join(', ')}.`, skippedNote]
            .filter(Boolean)
            .join(' ');
        toast.warning(message, { description });
        return;
    }

    if (notification.notified > 0) {
        const description = [describeRecipients(notification), skippedNote].filter(Boolean).join(' ');
        toast.success(message, description ? { description } : undefined);
        return;
    }

    toast.success(message, skippedNote ? { description: skippedNote } : undefined);
}
