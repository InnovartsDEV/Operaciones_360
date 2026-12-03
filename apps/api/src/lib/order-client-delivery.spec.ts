import {
  createOrderClientDelivery,
  orderClientDeliveryFields,
  writeOrderClientDelivery,
} from './order-client-delivery';

const date = new Date('2026-12-10T00:00:00.000Z');

const fakeClient = () => {
  const mocks = {
    deliveryDeleteMany: jest.fn(),
    vehicleDeleteMany: jest.fn(),
    vehicleUpdateMany: jest.fn(),
  };
  const client = {
    orderClientDelivery: { deleteMany: mocks.deliveryDeleteMany },
    orderClientDeliveryVehicle: {
      deleteMany: mocks.vehicleDeleteMany,
      updateMany: mocks.vehicleUpdateMany,
    },
  } as never;
  return { client, mocks };
};

describe('order client delivery', () => {
  it('reads the listed vehicles in order and the principal apart', () => {
    expect(
      orderClientDeliveryFields({ deliveryDate: date }, [
        { vehicleId: 'v2', position: 2, isPrincipal: false },
        { vehicleId: 'v9', position: null, isPrincipal: true },
        { vehicleId: 'v1', position: 1, isPrincipal: false },
      ]),
    ).toEqual({
      deliveryVehicleIds: ['v1', 'v2'],
      deliveryPrincipalVehicleId: 'v9',
      deliveryDate: date,
    });
  });

  it('reads an order without delivery as empty', () => {
    expect(orderClientDeliveryFields(null, [])).toEqual({
      deliveryVehicleIds: [],
      deliveryPrincipalVehicleId: null,
      deliveryDate: null,
    });
  });

  it('creates no rows without delivery', () => {
    expect(createOrderClientDelivery(null)).toEqual({});
  });

  it('creates the date and the vehicles with the principal marked', () => {
    expect(
      createOrderClientDelivery({
        vehicleIds: ['v1', 'v2'],
        principalVehicleId: 'v2',
        deliveryDate: date,
      }),
    ).toEqual({
      clientDelivery: { create: { deliveryDate: date } },
      clientDeliveryVehicles: {
        create: [
          { vehicleId: 'v1', position: 1, isPrincipal: false },
          { vehicleId: 'v2', position: 2, isPrincipal: true },
        ],
      },
    });
  });

  it('keeps a principal outside the list as an unlisted row', () => {
    expect(
      createOrderClientDelivery({
        vehicleIds: [],
        principalVehicleId: 'v3',
        deliveryDate: null,
      }),
    ).toEqual({
      clientDeliveryVehicles: {
        create: [{ vehicleId: 'v3', position: null, isPrincipal: true }],
      },
    });
  });

  it('replaces the vehicles and drops the date when the delivery is cleared', async () => {
    const { client, mocks } = fakeClient();
    await expect(
      writeOrderClientDelivery(client, 'o1', { delivery: null }),
    ).resolves.toEqual({ clientDeliveryVehicles: { deleteMany: {} } });
    expect(mocks.deliveryDeleteMany).toHaveBeenCalledWith({
      where: { orderId: 'o1' },
    });
  });

  it('upserts the date without touching the vehicles', async () => {
    const { client, mocks } = fakeClient();
    await expect(
      writeOrderClientDelivery(client, 'o1', { deliveryDate: date }),
    ).resolves.toEqual({
      clientDelivery: {
        upsert: {
          create: { deliveryDate: date },
          update: { deliveryDate: date },
        },
      },
    });
    expect(mocks.vehicleUpdateMany).not.toHaveBeenCalled();
  });

  it('moves the principal mark to the new vehicle', async () => {
    const { client, mocks } = fakeClient();
    await expect(
      writeOrderClientDelivery(client, 'o1', { principalVehicleId: 'v4' }),
    ).resolves.toEqual({
      clientDeliveryVehicles: {
        upsert: {
          where: { orderId_vehicleId: { orderId: 'o1', vehicleId: 'v4' } },
          create: { vehicleId: 'v4', position: null, isPrincipal: true },
          update: { isPrincipal: true },
        },
      },
    });
    expect(mocks.vehicleDeleteMany).toHaveBeenCalledWith({
      where: { orderId: 'o1', position: null, vehicleId: { not: 'v4' } },
    });
    expect(mocks.vehicleUpdateMany).toHaveBeenCalledWith({
      where: { orderId: 'o1', isPrincipal: true, vehicleId: { not: 'v4' } },
      data: { isPrincipal: false },
    });
  });

  it('does nothing when no delivery field changes', async () => {
    const { client, mocks } = fakeClient();
    await expect(writeOrderClientDelivery(client, 'o1', {})).resolves.toEqual(
      {},
    );
    expect(mocks.deliveryDeleteMany).not.toHaveBeenCalled();
    expect(mocks.vehicleDeleteMany).not.toHaveBeenCalled();
  });
});
