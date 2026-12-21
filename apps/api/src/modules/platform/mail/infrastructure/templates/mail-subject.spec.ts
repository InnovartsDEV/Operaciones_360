import type { MailJobPayload } from '../../domain/mail-job';
import { getMailSubject } from './mail-subject';

function collectionJob(wasteEnabled: boolean): MailJobPayload {
  return {
    type: 'sendCollectionRecordedEmail',
    to: 'cliente@x.co',
    details: {
      clientName: 'Cliente',
      serviceNumber: 'SV-1',
      folio: null,
      recordedAt: '2026-12-17T15:00:00.000Z',
      manifestNumber: null,
      wasteEnabled,
      discharges: [],
      portalUrl: 'https://app.example.com/portal',
    },
  };
}

describe('getMailSubject', () => {
  it('keeps the collection subject with WASTE', () => {
    expect(getMailSubject(collectionJob(true))).toBe(
      'Recolección realizada – Servicio SV-1',
    );
  });

  it('keeps the collection subject for queued jobs without wasteEnabled', () => {
    const job = collectionJob(true);
    if (job.type !== 'sendCollectionRecordedEmail') throw new Error('job');
    const details: Partial<typeof job.details> = { ...job.details };
    delete details.wasteEnabled;
    expect(
      getMailSubject({ ...job, details: details as typeof job.details }),
    ).toBe('Recolección realizada – Servicio SV-1');
  });

  it('uses servicio wording without WASTE', () => {
    expect(getMailSubject(collectionJob(false))).toBe(
      'Servicio realizado – Servicio SV-1',
    );
  });
});
