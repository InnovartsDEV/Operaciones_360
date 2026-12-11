import type { DisposalTrip } from '../domain/entities/disposal-trip.entity';
import { DisposalTripExportService } from './disposal-trip-export.service';

const ORG = 'org-1';
const ENTRY_AT = new Date('2026-08-24T20:04:27.000Z');
const EXIT_AT = new Date('2026-08-25T04:54:09.000Z');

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
    manifestNumber: 'MAN-1',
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
    ticketNumber: 1,
    status: 'FINALIZADO',
    entryScaleId: 'scale-1',
    entryWeight: 29100,
    entryAt: ENTRY_AT,
    entryByMemberId: null,
    exitScaleId: 'scale-1',
    exitWeight: 10970.5,
    exitAt: EXIT_AT,
    exitByMemberId: null,
    netWeight: 18129.5,
    tareWeight: null,
    netWeightMethod: 'ENTRADA_SALIDA',
    unloadedAt: null,
    unloadedSource: null,
    unloadedByDriverId: null,
    unloadedByMemberId: null,
    observations: 'Sin novedad',
    servedRequestsCount: 1,
    dateReviewNeeded: false,
    createdAt: ENTRY_AT,
    updatedAt: EXIT_AT,
    entries: [makeEntry()],
    ...overrides,
  };
}

function makeService(trips: DisposalTrip[]) {
  const disposalTrips = {
    findFinalizedInRange: jest.fn().mockResolvedValue(trips),
    findParameterNames: jest.fn().mockResolvedValue({
      'wt-1': 'Hormigón',
      'wt-2': 'Arenas',
      'origin-1': 'Obra',
      'origin-2': 'Demolición',
      'veh-type': 'Volqueta',
    }),
    findDriverNames: jest.fn().mockResolvedValue({ 'drv-1': 'Carlos Ramírez' }),
    findVehicleTypeIds: jest
      .fn()
      .mockResolvedValue({ 'veh-1': 'veh-type', 'veh-2': 'veh-type' }),
    findTreatmentNames: jest.fn().mockResolvedValue({
      'treat-1': 'Relleno',
      'treat-2': 'Compostaje',
    }),
    findDischargeConsecutives: jest.fn().mockResolvedValue({
      'ss-1:wt-1': 41,
    }),
    findWasteTypeFlags: jest.fn().mockResolvedValue({
      'wt-1': { codigoRespel: 'Y8.7', peligroso: true },
      'wt-2': { codigoRespel: null, peligroso: false },
    }),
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
  const renderer = {
    render: jest.fn().mockResolvedValue(Buffer.from('xlsx-bytes')),
  };
  const scheduledServices = {
    findByIds: jest.fn().mockResolvedValue([{ id: 'ss-1' }, { id: 'ss-2' }]),
  };
  const addressResolver = {
    resolve: jest.fn().mockResolvedValue(new Map([['ss-1', 'Calle 1 # 2-3']])),
  };
  const service = new DisposalTripExportService(
    disposalTrips as never,
    clientDirectory as never,
    renderer as never,
    scheduledServices as never,
    addressResolver as never,
  );
  return { service, disposalTrips, clientDirectory, renderer };
}

const QUERY = { from: '2026-08-24', to: '2026-08-26' };

describe('DisposalTripExportService', () => {
  it('maps and formats one entry into the 26 export fields', async () => {
    const { service } = makeService([makeTrip()]);

    const rows = await service.buildRows(ORG, QUERY);

    expect(rows).toEqual([
      {
        id_registro: 'e-1',
        fecha_entrada: '24/08/2026',
        hora_entrada: '15:04:27',
        fecha_salida: '24/08/2026',
        hora_salida: '23:54:09',
        placa: 'TMV690',
        tipo_vehiculo: 'Volqueta',
        conductor: 'Carlos Ramírez',
        cliente: 'Servicios Industriales SAS',
        generador: 'DISTRISERVICES SA',
        direccion: 'Calle 1 # 2-3',
        residuo: 'Hormigón',
        corriente_peligrosidad: 'Y8.7',
        origen: 'Obra',
        Manifiesto: 'MAN-1',
        tratamiento: 'Relleno',
        peso_entrada: 29100,
        peso_salida: 10970.5,
        peso_neto: 18129.5,
        tara: null,
        metodo_calculo: 'Entrada – salida',
        observaciones: 'Sin novedad',
        consecutivo_manual: 41,
        kg_declarados: null,
        fuente_kg_declarados: '',
        peso_neto_asignado: null,
      },
    ]);
    expect(Object.keys(rows[0])).toHaveLength(26);
  });

  it('exports the declared and allocated kg of each entry', async () => {
    const { service } = makeService([
      makeTrip({
        entries: [
          makeEntry({
            declaredKg: 18000,
            declaredKgSource: 'BASCULA',
            allocatedNetWeight: 18129.5,
          }),
        ],
      }),
    ]);

    const [row] = await service.buildRows(ORG, QUERY);

    expect(row).toMatchObject({
      kg_declarados: 18000,
      fuente_kg_declarados: 'Báscula',
      peso_neto_asignado: 18129.5,
    });
  });

  it('leaves the manual consecutive null when the entry has no discharge', async () => {
    const { service, disposalTrips } = makeService([makeTrip()]);
    disposalTrips.findDischargeConsecutives.mockResolvedValue({});

    const [row] = await service.buildRows(ORG, QUERY);

    expect(row.consecutivo_manual).toBeNull();
  });

  it('resolves manual consecutives in one batch query for the organization', async () => {
    const trip = makeTrip({
      entries: [
        makeEntry({ id: 'e-1' }),
        makeEntry({ id: 'e-2', wasteTypeId: 'wt-2' }),
      ],
    });
    const { service, disposalTrips } = makeService([trip]);
    disposalTrips.findDischargeConsecutives.mockResolvedValue({
      'ss-1:wt-1': 7,
      'ss-1:wt-2': 8,
    });

    const rows = await service.buildRows(ORG, QUERY);

    expect(rows.map((row) => row.consecutivo_manual)).toEqual([7, 8]);
    expect(disposalTrips.findDischargeConsecutives).toHaveBeenCalledTimes(1);
    expect(disposalTrips.findDischargeConsecutives).toHaveBeenCalledWith(ORG, [
      'ss-1',
    ]);
  });

  it('produces one row per entry repeating trip data', async () => {
    const trip = makeTrip({
      entries: [
        makeEntry({ id: 'e-1' }),
        makeEntry({
          id: 'e-2',
          wasteTypeId: 'wt-2',
          originId: 'origin-2',
          originAddress: null,
          treatmentId: 'treat-2',
        }),
      ],
    });
    const { service } = makeService([trip]);

    const rows = await service.buildRows(ORG, QUERY);

    expect(rows.map((row) => row.id_registro)).toEqual(['e-1', 'e-2']);
    expect(rows[1]).toMatchObject({
      residuo: 'Arenas',
      corriente_peligrosidad: '',
      origen: 'Demolición',
      tratamiento: 'Compostaje',
      placa: 'TMV690',
      peso_neto: 18129.5,
    });
  });

  it('uses empty values for missing data', async () => {
    const trip = makeTrip({
      driverId: null,
      observations: null,
      exitAt: null,
      exitWeight: null,
      netWeight: null,
      entryAt: null,
      entries: [makeEntry({ clientId: null, manifestNumber: null })],
    });
    const { service } = makeService([trip]);

    const [row] = await service.buildRows(ORG, QUERY);

    expect(row).toMatchObject({
      fecha_entrada: '',
      hora_entrada: '',
      fecha_salida: '',
      hora_salida: '',
      conductor: '',
      cliente: '',
      Manifiesto: '',
      observaciones: '',
      peso_salida: null,
      peso_neto: null,
    });
  });

  it('uses empty text when a referenced name cannot be resolved', async () => {
    const { service, disposalTrips } = makeService([makeTrip()]);
    disposalTrips.findParameterNames.mockResolvedValue({});
    disposalTrips.findTreatmentNames.mockResolvedValue({});
    disposalTrips.findVehicleTypeIds.mockResolvedValue({ 'veh-1': null });

    const [row] = await service.buildRows(ORG, QUERY);

    expect(row).toMatchObject({
      tipo_vehiculo: '',
      residuo: '',
      origen: '',
      tratamiento: '',
    });
  });

  it('preserves the repository ordering', async () => {
    const { service } = makeService([
      makeTrip({
        id: 'trip-a',
        entries: [makeEntry({ id: 'a-1' }), makeEntry({ id: 'a-2' })],
      }),
      makeTrip({
        id: 'trip-b',
        tripNumber: 2,
        entries: [makeEntry({ id: 'b-1' })],
      }),
    ]);

    const rows = await service.buildRows(ORG, QUERY);

    expect(rows.map((row) => row.id_registro)).toEqual(['a-1', 'a-2', 'b-1']);
  });

  it('queries only the given organization with the inclusive range', async () => {
    const { service, disposalTrips } = makeService([makeTrip()]);

    await service.buildRows(ORG, QUERY);

    expect(disposalTrips.findFinalizedInRange).toHaveBeenCalledTimes(1);
    expect(disposalTrips.findFinalizedInRange).toHaveBeenCalledWith(
      ORG,
      new Date('2026-08-24T00:00:00.000Z'),
      new Date('2026-08-26T00:00:00.000Z'),
    );
    expect(disposalTrips.findDriverNames.mock.calls[0][0]).toBe(ORG);
    expect(disposalTrips.findVehicleTypeIds.mock.calls[0][0]).toBe(ORG);
    expect(disposalTrips.findTreatmentNames.mock.calls[0][0]).toBe(ORG);
    expect(disposalTrips.findParameterNames.mock.calls[0][0]).toBe(ORG);
  });

  it('returns an empty list and skips lookups when there are no trips', async () => {
    const { service, disposalTrips, clientDirectory } = makeService([]);

    await expect(service.buildRows(ORG, QUERY)).resolves.toEqual([]);

    expect(clientDirectory.findOrganizationClients).not.toHaveBeenCalled();
    expect(disposalTrips.findParameterNames).not.toHaveBeenCalled();
    expect(disposalTrips.findDriverNames).not.toHaveBeenCalled();
    expect(disposalTrips.findVehicleTypeIds).not.toHaveBeenCalled();
    expect(disposalTrips.findTreatmentNames).not.toHaveBeenCalled();
  });

  it('resolves names in batch regardless of row count', async () => {
    const trips = Array.from({ length: 5 }, (_, index) =>
      makeTrip({
        id: `trip-${index}`,
        vehicleId: index % 2 === 0 ? 'veh-1' : 'veh-2',
        tripNumber: index + 1,
        entries: [
          makeEntry({ id: `e-${index}-1` }),
          makeEntry({ id: `e-${index}-2`, wasteTypeId: 'wt-2' }),
        ],
      }),
    );
    const { service, disposalTrips, clientDirectory } = makeService(trips);

    const rows = await service.buildRows(ORG, QUERY);

    expect(rows).toHaveLength(10);
    expect(clientDirectory.findOrganizationClients).toHaveBeenCalledTimes(1);
    expect(clientDirectory.findOrganizationClients).toHaveBeenCalledWith(ORG, [
      'client-1',
    ]);
    expect(disposalTrips.findDriverNames).toHaveBeenCalledTimes(1);
    expect(disposalTrips.findDriverNames).toHaveBeenCalledWith(ORG, ['drv-1']);
    expect(disposalTrips.findVehicleTypeIds).toHaveBeenCalledTimes(1);
    expect(disposalTrips.findVehicleTypeIds).toHaveBeenCalledWith(ORG, [
      'veh-1',
      'veh-2',
    ]);
    expect(disposalTrips.findTreatmentNames).toHaveBeenCalledTimes(1);
    expect(disposalTrips.findTreatmentNames).toHaveBeenCalledWith(ORG, [
      'treat-1',
    ]);
    expect(disposalTrips.findParameterNames).toHaveBeenCalledTimes(1);
    const ids = disposalTrips.findParameterNames.mock.calls[0][1] as string[];
    expect([...ids].sort()).toEqual(
      ['origin-1', 'veh-type', 'wt-1', 'wt-2'].sort(),
    );
  });
});

describe('DisposalTripExportService.generate', () => {
  it('renders the built rows and names the file after the range', async () => {
    const { service, renderer } = makeService([makeTrip()]);

    const result = await service.generate(ORG, {
      from: '2026-08-24',
      to: '2026-08-25',
    });

    expect(result.filename).toBe('pesaje_2026-08-24_2026-08-25.xlsx');
    expect(result.buffer).toEqual(Buffer.from('xlsx-bytes'));
    expect(result.rowCount).toBe(1);
    const rows = renderer.render.mock.calls[0][0];
    expect(rows).toHaveLength(1);
    expect(rows[0].id_registro).toBe('e-1');
  });

  it('renders an empty row list when no trips match', async () => {
    const { service, renderer } = makeService([]);

    const result = await service.generate(ORG, {
      from: '2026-08-24',
      to: '2026-08-24',
    });

    expect(renderer.render).toHaveBeenCalledWith([]);
    expect(result.rowCount).toBe(0);
  });
});
