import {
  createOrderPickup,
  createOrderStops,
  orderPickupFields,
  orderStopsFields,
} from './order-pickup';

describe('order pickup', () => {
  it('creates no stop when the request has no pickup data', () => {
    expect(
      createOrderPickup({ pickupAddress: null, pickupWeekdays: [] }),
    ).toBeUndefined();
  });

  it('creates the pickup as the first stop', () => {
    expect(
      createOrderPickup({ pickupAddress: 'Cra 7', pickupWeekdays: ['Lun'] }),
    ).toEqual({
      create: {
        position: 1,
        kind: 'PICKUP',
        address: 'Cra 7',
        department: null,
        city: null,
        lat: null,
        lng: null,
        frequencyId: null,
        startDate: null,
        weekdays: ['Lun'],
      },
    });
  });

  it('drops incomplete coordinates', () => {
    expect(createOrderPickup({ pickupLat: 4.6 })).toBeUndefined();
  });

  it('keeps coordinates equal to zero', () => {
    expect(
      createOrderPickup({ pickupLat: 0, pickupLng: -74.1 })?.create,
    ).toMatchObject({ lat: 0, lng: -74.1 });
  });

  it('returns empty fields for a request without stops', () => {
    expect(orderPickupFields([])).toEqual({
      pickupAddress: null,
      pickupDepartment: null,
      pickupCity: null,
      pickupLat: null,
      pickupLng: null,
      pickupFrequencyId: null,
      pickupStartDate: null,
      pickupWeekdays: [],
    });
  });
});

describe('order stops', () => {
  const pickup = {
    pickupAddress: 'Calle 1',
    pickupDepartment: 'Antioquia',
    pickupCity: 'Medellín',
  };
  const dropoff = {
    dropoffAddress: 'Carrera 2',
    dropoffDepartment: 'Cundinamarca',
    dropoffCity: 'Bogotá, D.C.',
  };

  it('adds the delivery as the second stop', () => {
    expect(createOrderStops({ ...pickup, ...dropoff })).toEqual({
      create: [
        expect.objectContaining({ position: 1, kind: 'PICKUP' }),
        {
          position: 2,
          kind: 'DELIVERY',
          address: 'Carrera 2',
          department: 'Cundinamarca',
          city: 'Bogotá, D.C.',
          lat: null,
          lng: null,
        },
      ],
    });
  });

  it('creates only the pickup when there is no delivery', () => {
    expect(createOrderStops(pickup)).toEqual({
      create: [expect.objectContaining({ position: 1, kind: 'PICKUP' })],
    });
  });

  it('creates nothing without stops', () => {
    expect(createOrderStops({})).toBeUndefined();
  });

  it('reads pickup and delivery apart', () => {
    const base = {
      lat: null,
      lng: null,
      frequencyId: null,
      startDate: null,
      weekdays: [],
    };
    const fields = orderStopsFields([
      {
        ...base,
        kind: 'PICKUP',
        address: 'Calle 1',
        department: 'A',
        city: 'B',
      },
      {
        ...base,
        kind: 'DELIVERY',
        address: 'Carrera 2',
        department: 'C',
        city: 'D',
      },
    ]);
    expect(fields.pickupAddress).toBe('Calle 1');
    expect(fields.dropoffAddress).toBe('Carrera 2');
    expect(fields.dropoffCity).toBe('D');
  });

  it('reads a request without delivery as empty', () => {
    expect(orderStopsFields([])).toMatchObject({
      dropoffAddress: null,
      dropoffDepartment: null,
      dropoffCity: null,
      dropoffLat: null,
      dropoffLng: null,
    });
  });
});
