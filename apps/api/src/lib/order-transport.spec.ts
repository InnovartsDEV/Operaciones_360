import {
  createOrderTransport,
  orderTransportFields,
  upsertOrderTransport,
} from './order-transport';

describe('order transport', () => {
  it('creates no row when the request has no transport data', () => {
    expect(
      createOrderTransport({ vehicleTypeId: null, transportValue: null }),
    ).toBeUndefined();
  });

  it('creates the row with every field when any is present', () => {
    expect(createOrderTransport({ tripsCount: 0 })).toEqual({
      create: {
        vehicleTypeId: null,
        axleConfigurationId: null,
        manualTrips: null,
        tripsCount: 0,
        tarifaVehiculoId: null,
        vehicleTariffValue: null,
        listVehicleTariffValue: null,
        transportValue: null,
      },
    });
  });

  it('updates only the given fields of an existing row', () => {
    expect(upsertOrderTransport({ manualTrips: 2, tripsCount: 2 })).toEqual({
      upsert: {
        create: {
          vehicleTypeId: null,
          axleConfigurationId: null,
          manualTrips: 2,
          tripsCount: 2,
          tarifaVehiculoId: null,
          vehicleTariffValue: null,
          listVehicleTariffValue: null,
          transportValue: null,
        },
        update: { manualTrips: 2, tripsCount: 2 },
      },
    });
  });

  it('returns empty fields for a request without transport', () => {
    expect(orderTransportFields(null)).toEqual({
      vehicleTypeId: null,
      axleConfigurationId: null,
      manualTrips: null,
      tripsCount: null,
      tarifaVehiculoId: null,
      vehicleTariffValue: null,
      listVehicleTariffValue: null,
      transportValue: null,
    });
  });
});
