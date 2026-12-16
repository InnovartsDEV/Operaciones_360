import {
  ORGANIZATION_MODULES,
  arePermissionsInEnabledModules,
  filterGrantedByModules,
  ORDER_WORKFLOW_CURRENT_TEMPLATE,
  resolveTransition,
  moduleForPermission,
  modulesForPermission,
  portalDeliveriesEnabled,
  withCompanionModules,
} from '@repo/shared';
import {
  ensureDefaultModules,
  getEnabledModules,
  invalidateOrganizationModules,
} from './organization-modules';

const ALL = [...ORGANIZATION_MODULES];

function prismaWith(modules: string[]) {
  return {
    organizationModule: {
      findMany: jest
        .fn()
        .mockResolvedValue(modules.map((module) => ({ module }))),
      createMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
  };
}

describe('módulos por organización', () => {
  describe('moduleForPermission', () => {
    it('asigna cada recurso a su módulo', () => {
      expect(moduleForPermission('wasteRequest', 'read')).toBe('ORDERS');
      expect(moduleForPermission('treatment', 'read')).toBe('WASTE');
      expect(moduleForPermission('weighing', 'registerEntry')).toBe('WEIGHING');
      expect(moduleForPermission('vehicle', 'create')).toBe('TMS_CORE');
      expect(moduleForPermission('wasteType', 'read')).toBe('TMS_CORE');
    });

    it('una acción puede pertenecer a otro módulo que su recurso', () => {
      expect(moduleForPermission('client', 'update')).toBe('TMS_CORE');
      expect(moduleForPermission('client', 'invitePortal')).toBe(
        'CUSTOMER_PORTAL',
      );
    });

    it('cotizar, cartera y citas exigen su servicio además de solicitudes', () => {
      expect(modulesForPermission('wasteRequest', 'negotiateTariff')).toEqual([
        'ORDERS',
        'QUOTES',
      ]);
      expect(modulesForPermission('wasteRequest', 'decideCartera')).toEqual([
        'ORDERS',
        'CREDIT_CHECK',
      ]);
      expect(modulesForPermission('deliveryProposal', 'read')).toEqual([
        'RECEIVING',
        'WASTE',
      ]);
    });

    it('los recursos de plataforma no dependen de ningún módulo', () => {
      expect(moduleForPermission('member', 'create')).toBeNull();
      expect(moduleForPermission('auditLog', 'read')).toBeNull();
    });
  });

  describe('arePermissionsInEnabledModules', () => {
    it('con todos los módulos, todo permiso queda disponible', () => {
      expect(
        arePermissionsInEnabledModules(
          {
            wasteRequest: ['read'],
            weighing: ['registerEntry'],
            client: ['invitePortal'],
          },
          ALL,
        ),
      ).toBe(true);
    });

    it('niega si alguno de los permisos pedidos es de un módulo apagado', () => {
      expect(
        arePermissionsInEnabledModules(
          { vehicle: ['read'], treatment: ['read'] },
          ['TMS_CORE'],
        ),
      ).toBe(false);
    });

    it('permite los de plataforma aunque no haya módulos', () => {
      expect(arePermissionsInEnabledModules({ member: ['read'] }, [])).toBe(
        true,
      );
    });
  });

  describe('filterGrantedByModules', () => {
    it('quita los permisos de módulos apagados y deja el resto', () => {
      const granted = [
        'vehicle:read',
        'wasteRequest:read',
        'treatment:read',
        'client:invitePortal',
        'client:update',
        'member:read',
      ];
      expect([...filterGrantedByModules(granted, ['TMS_CORE'])].sort()).toEqual(
        ['client:update', 'member:read', 'vehicle:read'].sort(),
      );
      expect(
        [...filterGrantedByModules(granted, ['TMS_CORE', 'ORDERS'])].sort(),
      ).toEqual(
        [
          'client:update',
          'member:read',
          'vehicle:read',
          'wasteRequest:read',
        ].sort(),
      );
    });

    it('con todos los módulos no quita nada', () => {
      const granted = [
        'vehicle:read',
        'wasteRequest:read',
        'weighing:read',
        'client:invitePortal',
      ];
      expect([...filterGrantedByModules(granted, ALL)]).toEqual(granted);
    });
  });

  describe('getEnabledModules', () => {
    beforeEach(() => invalidateOrganizationModules('org-1'));

    it('lee los módulos activos y los guarda en caché', async () => {
      const prisma = prismaWith(['TMS_CORE', 'WASTE']);
      const first = await getEnabledModules(prisma as never, 'org-1');
      const second = await getEnabledModules(prisma as never, 'org-1');
      expect([...first]).toEqual(['TMS_CORE', 'WASTE']);
      expect(second).toBe(first);
      expect(prisma.organizationModule.findMany).toHaveBeenCalledTimes(1);
      expect(prisma.organizationModule.findMany).toHaveBeenCalledWith({
        where: { organizationId: 'org-1', enabled: true },
        select: { module: true },
      });
    });

    it('vuelve a leer después de invalidar', async () => {
      const prisma = prismaWith(['TMS_CORE']);
      await getEnabledModules(prisma as never, 'org-1');
      invalidateOrganizationModules('org-1');
      await getEnabledModules(prisma as never, 'org-1');
      expect(prisma.organizationModule.findMany).toHaveBeenCalledTimes(2);
    });
  });

  describe('ensureDefaultModules', () => {
    it('una organización nueva arranca con transporte y portal de clientes', async () => {
      const prisma = prismaWith([]);
      await ensureDefaultModules(prisma as never, 'org-nueva');
      expect(prisma.organizationModule.createMany).toHaveBeenCalledWith({
        data: [
          { organizationId: 'org-nueva', module: 'TMS_CORE' },
          { organizationId: 'org-nueva', module: 'CUSTOMER_PORTAL' },
        ],
        skipDuplicates: true,
      });
    });
  });

  describe('portalDeliveriesEnabled', () => {
    it('exige portal de clientes y citas de entrega', () => {
      expect(portalDeliveriesEnabled(['CUSTOMER_PORTAL'])).toBe(false);
      expect(portalDeliveriesEnabled(['RECEIVING'])).toBe(false);
      expect(portalDeliveriesEnabled([])).toBe(false);
      expect(
        portalDeliveriesEnabled(['CUSTOMER_PORTAL', 'RECEIVING']),
      ).toBe(true);
      expect(
        portalDeliveriesEnabled(['CUSTOMER_PORTAL', 'RECEIVING', 'WASTE']),
      ).toBe(true);
      expect(
        portalDeliveriesEnabled(new Set(['CUSTOMER_PORTAL', 'RECEIVING'])),
      ).toBe(true);
    });
  });

  describe('servicios que se prenden juntos', () => {
    it('prender cotización prende el portal de clientes', () => {
      expect(withCompanionModules(['TMS_CORE', 'ORDERS', 'QUOTES'])).toEqual([
        'TMS_CORE',
        'ORDERS',
        'QUOTES',
        'CUSTOMER_PORTAL',
      ]);
      expect(withCompanionModules(['TMS_CORE', 'ORDERS'])).toEqual([
        'TMS_CORE',
        'ORDERS',
      ]);
    });
  });

  describe('estados sin cotización', () => {
    const review = (quotesEnabled: boolean) => {
      const resolution = resolveTransition(
        ORDER_WORKFLOW_CURRENT_TEMPLATE.definition,
        'PENDIENTE',
        'REVIEW',
        {
          checks: {
            'cliente-verificado': true,
            'mora-confirmada': false,
          },
          modules: new Set(quotesEnabled ? ['QUOTES'] : []),
        },
      );
      return resolution.status === 'ok' ? resolution.transition.to : null;
    };

    it('sin cotización, de pendiente se programa directo y no se va a cotización', () => {
      expect(review(false)).toBe('PROGRAMADA');
    });

    it('con cotización, todo sigue igual', () => {
      expect(review(true)).toBe('PENDIENTE_COTIZACION');
    });
  });
});
