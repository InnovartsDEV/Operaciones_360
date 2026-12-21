import { ConflictException, NotFoundException } from '@nestjs/common';
import { DEFAULT_TICKET_SETTINGS } from '@repo/shared';
import type { DisposalTrip } from '../domain/entities/disposal-trip.entity';
import { DisposalTripConflictError } from '../domain/ports/disposal-trip.repository.port';
import type { TicketData } from '../domain/ticket/ticket-data';
import { DisposalTripTicketService } from './disposal-trip-ticket.service';

const ORG = 'org-1';
const ENTRY_AT = new Date('2026-08-24T20:04:27.000Z');
const EXIT_AT = new Date('2026-08-24T20:54:27.000Z');

function makeEntry(overrides: Partial<DisposalTrip['entries'][number]> = {}) {
  return {
    id: 'e-1',
    organizationId: ORG,
    tripId: 'trip-1',
    scheduledServiceId: 'ss-1',
    clientId: 'client-1',
    generatorName: 'DISTRISERVICES SA',
    generatorDocument: '900000001',
    wasteTypeId: 'wt-1',
    originId: 'origin-1',
    originAddress: null,
    treatmentId: 'treat-1',
    disposalSiteId: 'site-1',
    disposalSiteRequiresUnloadConfirmation: true,
    manifestNumber: null,
    declaredKg: null,
    declaredKgSource: null,
    allocatedNetWeight: null,
    createdAt: ENTRY_AT,
    ...overrides,
  };
}

function makeTrip(overrides: Partial<DisposalTrip> = {}): DisposalTrip {
  return {
    id: 'trip-1',
    organizationId: ORG,
    vehicleId: 'veh-1',
    plate: 'TMV690',
    driverId: 'drv-1',
    serviceDate: new Date('2026-08-24T00:00:00.000Z'),
    tripNumber: 1,
    ticketNumber: 77524,
    status: 'FINALIZADO',
    entryScaleId: 'scale-1',
    entryWeight: 29100,
    entryAt: ENTRY_AT,
    entryByMemberId: null,
    exitScaleId: 'scale-1',
    exitWeight: 10970,
    exitAt: EXIT_AT,
    exitByMemberId: null,
    netWeight: 18130,
    tareWeight: null,
    netWeightMethod: null,
    unloadedAt: null,
    unloadedSource: null,
    unloadedByDriverId: null,
    unloadedByMemberId: null,
    observations: null,
    servedRequestsCount: 1,
    dateReviewNeeded: false,
    createdAt: ENTRY_AT,
    updatedAt: EXIT_AT,
    entries: [makeEntry()],
    ...overrides,
  };
}

function makeService(trip: DisposalTrip | null) {
  const disposalTrips = {
    findById: jest.fn().mockResolvedValue(trip),
    ensureTicketNumber: jest.fn().mockResolvedValue(9),
    findParameterNames: jest.fn().mockResolvedValue({
      'wt-1': 'Hormigón',
      'wt-2': 'Arenas',
      'origin-1': 'Obra',
      'veh-type': 'Volqueta',
    }),
    findDisposalSites: jest.fn().mockResolvedValue({
      'site-1': { id: 'site-1', code: 'C1', name: 'Celda 1' },
    }),
    findDriverNames: jest.fn().mockResolvedValue({ 'drv-1': 'Carlos Ramírez' }),
  };
  const clientDirectory = {
    findOrganizationClients: jest.fn().mockResolvedValue({
      'client-1': {
        id: 'client-1',
        name: 'Servicios Industriales SAS',
        documentNumber: '900871616',
      },
    }),
  };
  const vehicleCapacity = {
    getMaxCapacity: jest.fn().mockResolvedValue({ value: 99999, unit: 'kg' }),
  };
  const renderer = {
    render: jest.fn<Promise<Buffer>, [TicketData]>(() =>
      Promise.resolve(Buffer.from('%PDF-1.3')),
    ),
  };
  const vehicles = {
    findOne: jest.fn().mockResolvedValue({
      id: 'veh-1',
      vehicleTypeId: 'veh-type',
    }),
  };
  const service = new DisposalTripTicketService(
    disposalTrips as never,
    clientDirectory as never,
    vehicleCapacity as never,
    renderer as never,
    vehicles as never,
    { get: jest.fn().mockReturnValue('https://app.bioger.test/') } as never,
    {
      findByIds: jest
        .fn()
        .mockResolvedValue([
          { id: 'ss-1', sourceType: 'FIXED_ROUTE', isClientDelivery: false },
        ]),
    } as never,
  );
  return {
    service,
    disposalTrips,
    clientDirectory,
    vehicleCapacity,
    renderer,
    vehicles,
  };
}

function renderedData(renderer: {
  render: jest.Mock<Promise<Buffer>, [TicketData]>;
}): TicketData {
  return renderer.render.mock.calls[0][0];
}

describe('DisposalTripTicketService', () => {
  describe('generate', () => {
    it('fills the complete ticket of the exit stage', async () => {
      const { service, renderer } = makeService(makeTrip());

      const result = await service.generate(ORG, 'trip-1', 'exit');

      expect(result.ticketNumber).toBe(77524);
      expect(result.pdf.toString()).toBe('%PDF-1.3');
      expect(renderedData(renderer)).toEqual({
        header: { titleLines: [], detailLines: [] },
        logo: null,
        fields: DEFAULT_TICKET_SETTINGS.fields,
        texts: DEFAULT_TICKET_SETTINGS.texts,
        wasteEnabled: false,
        stage: 'exit',
        ticketNumber: '77524',
        client: 'Servicios Industriales SAS',
        nit: '900871616',
        generator: 'DISTRISERVICES SA',
        plate: 'TMV690',
        firstWeightAt: '24/08/2026 03:04:27 p. m.',
        secondWeightAtLabel: 'Fecha Peso 2',
        secondWeightAt: '24/08/2026 03:54:27 p. m.',
        firstWeight: '29.100 kg',
        secondWeightLabel: 'Peso 2',
        secondWeight: '10.970 kg',
        netWeight: '18.130 kg',
        netWeightMethod: 'Entrada - salida',
        allocation: '—',
        vehicleType: 'Volqueta',
        capacity: '99.999 kg',
        driver: 'Carlos Ramírez',
        product: 'Hormigón',
        entryType: 'Ruta fija',
        origin: 'Obra',
        destination: 'Celda 1',
        note: '—',
        verificationUrl: 'https://app.bioger.test/portal/pesajes/trip-1',
      });
    });

    it('leaves the second weighing empty in the entry stage', async () => {
      const trip = makeTrip({
        status: 'EN_PLANTA',
        exitWeight: null,
        exitAt: null,
        netWeight: null,
      });
      const { service, renderer } = makeService(trip);

      await service.generate(ORG, 'trip-1', 'entry');

      expect(renderedData(renderer)).toEqual(
        expect.objectContaining({
          stage: 'entry',
          firstWeight: '29.100 kg',
          secondWeightAtLabel: 'Fecha Peso 2',
          secondWeightAt: '—',
          secondWeightLabel: 'Peso 2',
          secondWeight: '—',
          netWeight: '—',
          netWeightMethod: 'Entrada - salida',
        }),
      );
    });

    it('lists distinct values when the trip served several requests', async () => {
      const trip = makeTrip({
        entries: [
          makeEntry(),
          makeEntry({
            id: 'e-2',
            scheduledServiceId: 'ss-2',
            clientId: null,
            generatorName: 'OTRO GENERADOR',
            generatorDocument: '900000002',
            wasteTypeId: 'wt-2',
            disposalSiteId: null,
          }),
          makeEntry({ id: 'e-3', scheduledServiceId: 'ss-3' }),
        ],
      });
      const { service, renderer } = makeService(trip);

      await service.generate(ORG, 'trip-1', 'exit');

      expect(renderedData(renderer)).toEqual(
        expect.objectContaining({
          client: 'Servicios Industriales SAS',
          nit: '900871616, 900000002',
          generator: 'DISTRISERVICES SA, OTRO GENERADOR',
          product: 'Hormigón, Arenas',
          origin: 'Obra',
          destination: 'Celda 1',
        }),
      );
    });

    it('prints the net allocated to each entry once the trip is finalized', async () => {
      const trip = makeTrip({
        entries: [
          makeEntry({ allocatedNetWeight: 10878 }),
          makeEntry({
            id: 'e-2',
            scheduledServiceId: 'ss-2',
            clientId: null,
            generatorName: 'OTRO GENERADOR',
            wasteTypeId: 'wt-2',
            allocatedNetWeight: 7252,
          }),
        ],
      });
      const { service, renderer } = makeService(trip);

      await service.generate(ORG, 'trip-1', 'exit');

      expect(renderedData(renderer).allocation).toBe(
        'Hormigón · Servicios Industriales SAS: 10.878 kg, Arenas · OTRO GENERADOR: 7.252 kg',
      );
    });

    it('leaves the allocation empty in the entry stage', async () => {
      const trip = makeTrip({
        status: 'EN_PLANTA',
        exitWeight: null,
        exitAt: null,
        netWeight: null,
        entries: [makeEntry({ allocatedNetWeight: 100 })],
      });
      const { service, renderer } = makeService(trip);

      await service.generate(ORG, 'trip-1', 'entry');

      expect(renderedData(renderer).allocation).toBe('—');
    });

    it('shows SIN NOMBRE when the trip has no driver', async () => {
      const { service, renderer } = makeService(makeTrip({ driverId: null }));

      await service.generate(ORG, 'trip-1', 'exit');

      expect(renderedData(renderer).driver).toBe('SIN NOMBRE');
    });

    it('prints the observations as the note', async () => {
      const { service, renderer } = makeService(
        makeTrip({ observations: ' Lluvia ' }),
      );

      await service.generate(ORG, 'trip-1', 'exit');

      expect(renderedData(renderer).note).toBe('Lluvia');
    });

    it('assigns a ticket number to a trip that has none and reuses it', async () => {
      const { service, disposalTrips } = makeService(
        makeTrip({ ticketNumber: null }),
      );

      const result = await service.generate(ORG, 'trip-1', 'exit');

      expect(result.ticketNumber).toBe(9);
      expect(disposalTrips.ensureTicketNumber).toHaveBeenCalledWith(
        ORG,
        'trip-1',
      );
    });

    it('does not consume a number when the trip already has one', async () => {
      const { service, disposalTrips } = makeService(makeTrip());

      await service.generate(ORG, 'trip-1', 'exit');

      expect(disposalTrips.ensureTicketNumber).not.toHaveBeenCalled();
    });

    it('turns a lost numbering race into a conflict', async () => {
      const { service, disposalTrips } = makeService(
        makeTrip({ ticketNumber: null }),
      );
      disposalTrips.ensureTicketNumber.mockRejectedValue(
        new DisposalTripConflictError('Ya asignado.'),
      );

      await expect(
        service.generate(ORG, 'trip-1', 'exit'),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('rejects a trip that does not exist in the organization', async () => {
      const { service } = makeService(null);

      await expect(
        service.generate(ORG, 'trip-x', 'exit'),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('rejects the exit ticket of a trip that is not finished', async () => {
      const trip = makeTrip({
        status: 'EN_PLANTA',
        exitWeight: null,
        exitAt: null,
        netWeight: null,
      });
      const { service, renderer } = makeService(trip);

      await expect(
        service.generate(ORG, 'trip-1', 'exit'),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(renderer.render).not.toHaveBeenCalled();
    });

    it('rejects the entry ticket of a trip without entry', async () => {
      const trip = makeTrip({
        status: 'PENDIENTE_INGRESO',
        entryWeight: null,
        entryAt: null,
        exitWeight: null,
        exitAt: null,
        netWeight: null,
        ticketNumber: null,
        entries: [],
      });
      const { service, disposalTrips } = makeService(trip);

      await expect(
        service.generate(ORG, 'trip-1', 'entry'),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(disposalTrips.ensureTicketNumber).not.toHaveBeenCalled();
    });

    it('allows the entry ticket of a finished trip', async () => {
      const { service, renderer } = makeService(makeTrip());

      await service.generate(ORG, 'trip-1', 'entry');

      expect(renderedData(renderer).secondWeight).toBe('—');
    });
  });
});
