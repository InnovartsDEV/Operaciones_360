export type AssignmentNotificationRecipient = {
    name: string;
    email: string;
    kind: 'driver' | 'crew';
    role: string | null;
    sent: boolean;
};

export type AssignmentNotificationSummary = {
    notified: number;
    failed: number;
    skipped: string[];
    recipients: AssignmentNotificationRecipient[];
};
