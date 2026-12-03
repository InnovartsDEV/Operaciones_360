import { createOrderPickup, orderPickupFields } from './order-pickup';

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
