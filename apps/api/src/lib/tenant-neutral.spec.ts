import {
  EMPTY_TICKET_HEADER,
  clientFleetPlateTakenMessage,
  deliveryProposalSentMessage,
  fleetOwnerQuerySchema,
  parseWeighingSettings,
  resolveTicketHeader,
} from '@repo/shared';

describe('tenant neutral texts and settings', () => {
  it('builds the ticket header from the organization when nothing is configured', () => {
    expect(
      resolveTicketHeader(EMPTY_TICKET_HEADER, {
        name: 'Gan Dynamic',
        nit: '901234567',
      }),
    ).toEqual({
      titleLines: ['Gan Dynamic', 'NIT 901234567'],
      detailLines: [],
    });
    expect(
      resolveTicketHeader(EMPTY_TICKET_HEADER, { name: 'Sin NIT', nit: null }),
    ).toEqual({ titleLines: ['Sin NIT'], detailLines: [] });
  });

  it('uses the configured ticket header in order', () => {
    const settings = parseWeighingSettings(
      JSON.stringify({
        ticketHeader: {
          legalName: 'EMPRESA S.A.S.',
          taxId: 'NIT 1',
          facilityName: 'PLANTA',
          address: 'Calle 1',
          phone: 'Tel : 1',
        },
      }),
    );
    expect(
      resolveTicketHeader(settings.ticketHeader, { name: 'x', nit: '2' }),
    ).toEqual({
      titleLines: ['EMPRESA S.A.S.', 'NIT 1', 'PLANTA'],
      detailLines: ['Calle 1', 'Tel : 1'],
    });
  });

  it('treats the old fleet owner value as the own fleet', () => {
    expect(fleetOwnerQuerySchema.parse({ owner: 'bioger' })).toEqual({
      owner: 'own',
    });
    expect(fleetOwnerQuerySchema.parse({})).toEqual({ owner: 'own' });
    expect(fleetOwnerQuerySchema.parse({ owner: 'clients' })).toEqual({
      owner: 'clients',
    });
  });

  it('names the organization in client messages', () => {
    expect(clientFleetPlateTakenMessage('Gan Dynamic')).toBe(
      'Esta placa ya está registrada. Comunícate con Gan Dynamic.',
    );
    expect(deliveryProposalSentMessage('BIOGER')).toBe(
      'Enviamos tu entrega a BIOGER para aprobación.',
    );
  });
});
