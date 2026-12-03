import {
  createOrderCreditCheck,
  orderCreditCheckFields,
  writeOrderCreditCheck,
} from './order-credit-check';

const client = (updateMany = jest.fn()) =>
  ({ orderCreditCheck: { updateMany } }) as never;

describe('order credit check', () => {
  it('creates no row without cartera data', () => {
    expect(
      createOrderCreditCheck({
        carteraHasOverdue: null,
        creditStudyAuthorized: false,
      }),
    ).toBeUndefined();
  });

  it('creates the row when the check ran', () => {
    expect(
      createOrderCreditCheck({
        carteraCheckFailed: false,
        carteraHasOverdue: null,
      }),
    ).toEqual({
      create: { carteraCheckFailed: false, carteraHasOverdue: null },
    });
  });

  it('upserts when a change carries data', async () => {
    const updateMany = jest.fn();
    await expect(
      writeOrderCreditCheck(client(updateMany), 'o1', {
        carteraOverdueApproved: true,
      }),
    ).resolves.toEqual({
      creditCheck: {
        upsert: {
          create: { carteraOverdueApproved: true },
          update: { carteraOverdueApproved: true },
        },
      },
    });
    expect(updateMany).not.toHaveBeenCalled();
  });

  it('only clears an existing row when the change empties it', async () => {
    const updateMany = jest.fn();
    await expect(
      writeOrderCreditCheck(client(updateMany), 'o1', {
        carteraHasOverdue: null,
        carteraCheckedAt: undefined,
      }),
    ).resolves.toEqual({});
    expect(updateMany).toHaveBeenCalledWith({
      where: { orderId: 'o1' },
      data: { carteraHasOverdue: null },
    });
  });

  it('returns defaults for a request without a check', () => {
    expect(orderCreditCheckFields(null)).toEqual({
      carteraHasOverdue: null,
      carteraCheckFailed: null,
      carteraCheckedAt: null,
      carteraOverdueApproved: false,
      creditStudyAuthorized: false,
    });
  });
});
