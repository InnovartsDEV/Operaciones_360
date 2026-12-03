import {
  contractVehiclesCreate,
  createOrderContract,
  orderContractFields,
  quoteChangesOf,
} from './order-commercial';

describe('order commercial data', () => {
  it('creates no contract without a legal representative', () => {
    expect(createOrderContract({ legalRepresentative: null })).toBeUndefined();
  });

  it('creates the contract with the legal representative', () => {
    expect(
      createOrderContract({
        legalRepresentative: 'Ana',
        legalRepresentativeDocument: '1',
        legalRepresentativeDocumentPlace: 'Cali',
      }),
    ).toEqual({
      create: {
        legalRepresentative: 'Ana',
        legalRepresentativeDocument: '1',
        legalRepresentativeDocumentPlace: 'Cali',
      },
    });
  });

  it('returns contract vehicles without the fields that were not given', () => {
    const fields = orderContractFields({
      legalRepresentative: null,
      legalRepresentativeDocument: null,
      legalRepresentativeDocumentPlace: null,
      contractStartDate: null,
      contractEndDate: null,
      contractDurationMonths: null,
      vehicles: [
        {
          plate: 'ABC123',
          vehicleType: null,
          driver: 'Luis',
          driverDocument: '9',
          arl: null,
        },
      ],
    });
    expect(fields.contractVehicles).toEqual([
      { plate: 'ABC123', driver: 'Luis', driverDocument: '9' },
    ]);
  });

  it('returns null vehicles when the contract has none', () => {
    expect(orderContractFields(null).contractVehicles).toBeNull();
  });

  it('numbers contract vehicles in order', () => {
    expect(
      contractVehiclesCreate([
        { plate: 'A', driver: 'X' },
        { plate: 'B', driver: 'Y', arl: 'Sura' },
      ]).map((vehicle) => [vehicle.position, vehicle.plate, vehicle.arl]),
    ).toEqual([
      [1, 'A', null],
      [2, 'B', 'Sura'],
    ]);
  });

  it('keeps only the quote fields that change', () => {
    expect(
      quoteChangesOf({ quotedValue: 10, quoteRespondedAt: undefined }),
    ).toEqual({ quotedValue: 10 });
  });
});
