import {
  applyOrganizationScope,
  ORGANIZATION_SCOPED_MODELS,
  resolveOrganizationScopeMode,
} from './organization-scope.rules';
import {
  currentOrganizationScope,
  runInOrganizationScope,
  withoutOrganizationScope,
} from './organization-scope.context';

const ORG = 'org-a';
const OTHER = 'org-b';

describe('organization scope rules', () => {
  it('covers organization tables and leaves library and global tables out', () => {
    expect(ORGANIZATION_SCOPED_MODELS.has('Nodo')).toBe(true);
    expect(ORGANIZATION_SCOPED_MODELS.has('Order')).toBe(true);
    expect(ORGANIZATION_SCOPED_MODELS.has('Member')).toBe(false);
    expect(ORGANIZATION_SCOPED_MODELS.has('User')).toBe(false);
  });

  it('defaults to strict', () => {
    expect(resolveOrganizationScopeMode(undefined)).toBe('strict');
    expect(resolveOrganizationScopeMode('warn')).toBe('warn');
    expect(resolveOrganizationScopeMode('off')).toBe('off');
  });

  it('adds the active organization to a lookup by id', () => {
    const decision = applyOrganizationScope(
      'Nodo',
      'findUnique',
      { where: { id: 'a1' } },
      ORG,
    );
    expect(decision).toEqual({
      kind: 'allow',
      args: { where: { id: 'a1', organizationId: ORG } },
    });
  });

  it('adds the active organization to updates, deletes and lists without a filter', () => {
    expect(
      applyOrganizationScope(
        'Nodo',
        'update',
        { where: { id: 'a1' }, data: { name: 'x' } },
        ORG,
      ),
    ).toEqual({
      kind: 'allow',
      args: { where: { id: 'a1', organizationId: ORG }, data: { name: 'x' } },
    });
    expect(applyOrganizationScope('Nodo', 'deleteMany', {}, ORG)).toEqual({
      kind: 'allow',
      args: { where: { organizationId: ORG } },
    });
  });

  it('keeps a query that already filters by organization, even through a relation', () => {
    const args = { where: { client: { organizationId: ORG }, id: 'o1' } };
    expect(applyOrganizationScope('Order', 'findFirst', args, ORG)).toEqual({
      kind: 'allow',
      args,
    });
  });

  it('keeps rows shared with every organization visible', () => {
    const decision = applyOrganizationScope(
      'ParameterType',
      'findMany',
      { where: { active: true } },
      ORG,
    );
    expect(decision).toEqual({
      kind: 'allow',
      args: {
        where: {
          active: true,
          AND: [{ OR: [{ organizationId: ORG }, { organizationId: null }] }],
        },
      },
    });
  });

  it('rejects a filter or new row with another organization', () => {
    expect(
      applyOrganizationScope(
        'Nodo',
        'findMany',
        { where: { organizationId: OTHER } },
        ORG,
      ).kind,
    ).toBe('violation');
    expect(
      applyOrganizationScope(
        'Nodo',
        'findMany',
        { where: { organizationId: { in: [ORG, OTHER] } } },
        ORG,
      ).kind,
    ).toBe('violation');
    expect(
      applyOrganizationScope(
        'Nodo',
        'create',
        { data: { organizationId: OTHER, name: 'x' } },
        ORG,
      ).kind,
    ).toBe('violation');
  });

  it('rejects new rows without organization', () => {
    expect(
      applyOrganizationScope('Nodo', 'create', { data: { name: 'x' } }, ORG)
        .kind,
    ).toBe('violation');
    expect(
      applyOrganizationScope(
        'Nodo',
        'createMany',
        { data: [{ organizationId: ORG }, { name: 'x' }] },
        ORG,
      ).kind,
    ).toBe('violation');
    expect(
      applyOrganizationScope(
        'Nodo',
        'upsert',
        { where: { id: 'a1' }, create: { name: 'x' }, update: {} },
        ORG,
      ).kind,
    ).toBe('violation');
  });

  it('rejects a query without organization when there is no active organization', () => {
    expect(
      applyOrganizationScope('Nodo', 'findMany', { where: {} }, null).kind,
    ).toBe('violation');
  });

  it('allows an explicit query across organizations', () => {
    const args = { where: { userId: 'u1', organizationId: { not: ORG } } };
    expect(applyOrganizationScope('Driver', 'count', args, ORG)).toEqual({
      kind: 'allow',
      args,
    });
  });

  it('ignores tables without organization', () => {
    const args = { where: { id: 'u1' } };
    expect(applyOrganizationScope('User', 'findUnique', args, ORG)).toEqual({
      kind: 'allow',
      args,
    });
  });
});

describe('organization scope context', () => {
  it('keeps each request scope apart and can lift it on purpose', async () => {
    const seen: Array<string | null | undefined> = [];
    const read = async (label: string) => {
      await new Promise((resolve) => setTimeout(resolve, 5));
      seen.push(`${label}:${currentOrganizationScope()?.organizationId}`);
    };
    await Promise.all([
      runInOrganizationScope(
        { organizationId: ORG, crossOrganization: false, route: 'a' },
        () => read('a'),
      ),
      runInOrganizationScope(
        { organizationId: OTHER, crossOrganization: false, route: 'b' },
        () => read('b'),
      ),
    ]);
    expect(seen.sort()).toEqual([`a:${ORG}`, `b:${OTHER}`]);

    const lifted = runInOrganizationScope(
      { organizationId: ORG, crossOrganization: false, route: 'c' },
      () => withoutOrganizationScope(() => currentOrganizationScope()),
    );
    expect(lifted?.crossOrganization).toBe(true);
    expect(currentOrganizationScope()).toBeUndefined();
  });
});
