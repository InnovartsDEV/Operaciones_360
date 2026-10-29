import type { ScheduledService } from '../domain/entities/scheduled-service.entity';
import {
  pickServiceAddress,
  ServiceAddressResolver,
} from './service-address.resolver';

const ORG = 'org-1';

function makeService(
  overrides: Partial<ScheduledService> = {},
): ScheduledService {
  return {
    id: 'ss-1',
    organizationId: ORG,
    sourceType: 'FIXED_ROUTE',
    fixedRouteId: 'route-1',
    fixedRouteStopId: 'stop-1',
    clientId: 'client-1',
    externalRequestId: null,
    ...overrides,
  } as ScheduledService;
}

function reference(overrides: Record<string, unknown> = {}) {
  return {
    weekdays: [],
    startDate: null,
    frequencyLabel: null,
    address: null,
    lat: null,
    lng: null,
    clientAddress: null,
    ...overrides,
  };
}

function build(options: {
  stops?: { id: string; address: string | null }[];
  locations?: Record<string, unknown>;
  references?: Record<string, unknown>;
}) {
  const findStopsByIds = jest.fn().mockResolvedValue(options.stops ?? []);
  const findServiceLocations = jest
    .fn()
    .mockResolvedValue(options.locations ?? {});
  const findClientRecurringReferences = jest
    .fn()
    .mockResolvedValue(options.references ?? {});
  const resolver = new ServiceAddressResolver(
    { findStopsByIds } as never,
    { findServiceLocations } as never,
    {
      findClientRecurringReference: jest.fn(),
      findClientRecurringReferences,
    } as never,
  );
  return {
    resolver,
    findStopsByIds,
    findServiceLocations,
    findClientRecurringReferences,
  };
}

describe('pickServiceAddress', () => {
  it('follows request, stop, client and last request order', () => {
    expect(
      pickServiceAddress({
        requestAddress: 'R',
        stopAddress: 'S',
        reference: { clientAddress: 'C', address: 'L' },
      }),
    ).toBe('R');
    expect(
      pickServiceAddress({
        stopAddress: 'S',
        reference: { clientAddress: 'C', address: 'L' },
      }),
    ).toBe('S');
    expect(
      pickServiceAddress({ reference: { clientAddress: 'C', address: 'L' } }),
    ).toBe('C');
    expect(
      pickServiceAddress({ reference: { clientAddress: null, address: 'L' } }),
    ).toBe('L');
    expect(
      pickServiceAddress({ reference: { clientAddress: null, address: null } }),
    ).toBeNull();
    expect(pickServiceAddress({})).toBeNull();
  });
});

describe('ServiceAddressResolver', () => {
  it('uses the stop address first for a fixed route service', async () => {
    const { resolver, findClientRecurringReferences } = build({
      stops: [{ id: 'stop-1', address: 'Parada' }],
      references: {
        'client-1': reference({ clientAddress: 'Cliente', address: 'Ultima' }),
      },
    });

    const result = await resolver.resolve(ORG, [makeService()]);

    expect(result.get('ss-1')).toBe('Parada');
    expect(findClientRecurringReferences).not.toHaveBeenCalled();
  });

  it('falls back to the client address when the stop has none', async () => {
    const { resolver } = build({
      stops: [{ id: 'stop-1', address: null }],
      references: {
        'client-1': reference({ clientAddress: 'Cliente', address: 'Ultima' }),
      },
    });

    const result = await resolver.resolve(ORG, [makeService()]);

    expect(result.get('ss-1')).toBe('Cliente');
  });

  it('falls back to the last request address when the client has no address', async () => {
    const { resolver } = build({
      stops: [{ id: 'stop-1', address: null }],
      references: { 'client-1': reference({ address: 'Ultima' }) },
    });

    const result = await resolver.resolve(ORG, [makeService()]);

    expect(result.get('ss-1')).toBe('Ultima');
  });

  it('returns null when no level has an address', async () => {
    const { resolver } = build({
      stops: [{ id: 'stop-1', address: null }],
      references: { 'client-1': reference() },
    });

    const result = await resolver.resolve(ORG, [makeService()]);

    expect(result.get('ss-1')).toBeNull();
  });

  it('uses the waste request pickup address first for a request-linked service', async () => {
    const { resolver, findClientRecurringReferences } = build({
      stops: [{ id: 'stop-1', address: 'Parada' }],
      locations: {
        'wr-1': { lat: null, lng: null, address: 'Recogida' },
      },
    });

    const result = await resolver.resolve(ORG, [
      makeService({ externalRequestId: 'wr-1' }),
    ]);

    expect(result.get('ss-1')).toBe('Recogida');
    expect(findClientRecurringReferences).not.toHaveBeenCalled();
  });

  it('continues with the fixed route order when the request has no pickup address', async () => {
    const { resolver } = build({
      stops: [{ id: 'stop-1', address: 'Parada' }],
      locations: { 'wr-1': { lat: null, lng: null, address: null } },
    });

    const result = await resolver.resolve(ORG, [
      makeService({ externalRequestId: 'wr-1' }),
    ]);

    expect(result.get('ss-1')).toBe('Parada');
  });

  it('resolves a native ad hoc service from the client and never queries the location port', async () => {
    const { resolver, findServiceLocations, findStopsByIds } = build({
      references: {
        'client-1': reference({ clientAddress: 'Cliente', address: 'Ultima' }),
      },
    });

    const result = await resolver.resolve(ORG, [
      makeService({
        sourceType: 'AD_HOC',
        fixedRouteId: null,
        fixedRouteStopId: null,
        externalRequestId: 'native:abc',
      }),
    ]);

    expect(result.get('ss-1')).toBe('Cliente');
    expect(findServiceLocations).not.toHaveBeenCalled();
    expect(findStopsByIds).not.toHaveBeenCalled();
  });

  it('returns null for a native ad hoc service without client', async () => {
    const { resolver } = build({});

    const result = await resolver.resolve(ORG, [
      makeService({
        sourceType: 'AD_HOC',
        fixedRouteId: null,
        fixedRouteStopId: null,
        clientId: null,
      }),
    ]);

    expect(result.get('ss-1')).toBeNull();
  });

  it('resolves many services with one call per port', async () => {
    const services = Array.from({ length: 30 }, (_, index) =>
      makeService({
        id: `ss-${index}`,
        fixedRouteStopId: `stop-${index}`,
        clientId: `client-${index}`,
        externalRequestId: index % 2 === 0 ? `wr-${index}` : null,
      }),
    );
    const {
      resolver,
      findStopsByIds,
      findServiceLocations,
      findClientRecurringReferences,
    } = build({});

    await resolver.resolve(ORG, services);

    expect(findStopsByIds).toHaveBeenCalledTimes(1);
    expect(findServiceLocations).toHaveBeenCalledTimes(1);
    expect(findClientRecurringReferences).toHaveBeenCalledTimes(1);
    expect(findClientRecurringReferences).toHaveBeenCalledWith(
      ORG,
      expect.arrayContaining(['client-0', 'client-29']),
    );
  });

  it('works without the optional ports', async () => {
    const resolver = new ServiceAddressResolver({
      findStopsByIds: jest
        .fn()
        .mockResolvedValue([{ id: 'stop-1', address: 'Parada' }]),
    } as never);

    const result = await resolver.resolve(ORG, [
      makeService(),
      makeService({ id: 'ss-2', fixedRouteStopId: 'stop-9' }),
    ]);

    expect(result.get('ss-1')).toBe('Parada');
    expect(result.get('ss-2')).toBeNull();
  });
});
