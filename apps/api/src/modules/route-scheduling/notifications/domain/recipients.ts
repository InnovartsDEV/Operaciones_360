import type { AssignmentNotificationSummary } from '@repo/shared';

export type AssignmentRecipient = {
  name: string;
  email: string;
  kind: 'driver' | 'crew';
  role: string | null;
};

export function driverRecipient(driver: {
  name: string;
  email: string | null;
}): AssignmentRecipient[] {
  if (!driver.email) return [];
  return [
    { name: driver.name, email: driver.email, kind: 'driver', role: null },
  ];
}

export function crewRecipients(
  crew: { name: string; email?: string | null; role?: string | null }[],
): { recipients: AssignmentRecipient[]; skipped: string[] } {
  const recipients: AssignmentRecipient[] = [];
  const skipped: string[] = [];
  for (const member of crew) {
    if (member.email) {
      recipients.push({
        name: member.name,
        email: member.email,
        kind: 'crew',
        role: member.role ?? null,
      });
    } else {
      skipped.push(member.name);
    }
  }
  return { recipients, skipped };
}

export function emptyNotificationSummary(
  skipped: string[] = [],
): AssignmentNotificationSummary {
  return { notified: 0, failed: 0, skipped, recipients: [] };
}

export function mergeNotificationSummaries(
  summaries: AssignmentNotificationSummary[],
): AssignmentNotificationSummary {
  return summaries.reduce<AssignmentNotificationSummary>(
    (acc, summary) => ({
      notified: acc.notified + summary.notified,
      failed: acc.failed + summary.failed,
      skipped: [...acc.skipped, ...summary.skipped],
      recipients: [...acc.recipients, ...summary.recipients],
    }),
    emptyNotificationSummary(),
  );
}

export function dedupeRecipients(
  list: AssignmentRecipient[],
): AssignmentRecipient[] {
  const seen = new Set<string>();
  const result: AssignmentRecipient[] = [];
  for (const recipient of list) {
    const key = recipient.email.trim().toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(recipient);
  }
  return result;
}
