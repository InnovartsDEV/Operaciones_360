
export const customStatement = {
    parameter: ['create', 'update', 'delete', 'toggleActive'],
    parameterType: ['create', 'update', 'delete'],
    area: ['create', 'update', 'delete', 'toggleActive', 'assignMember'],
    auditLog: ['read'],
    role: ['toggleActive'],
    zone: ['create', 'update', 'delete', 'toggleActive'],
    disposalSite: ['create', 'update', 'delete', 'toggleActive', 'assignWasteType'],
    scale: ['create', 'update', 'delete', 'toggleActive'],
    client: ['create', 'update', 'delete', 'toggleActive'],
    siesa: ['sync', 'read'],
    wasteRequest: ['create', 'read', 'update', 'delete', 'export', 'validateClient', 'manageNotificationSettings'],
    tariff: ['create', 'update', 'delete', 'toggleActive', 'assign'],
    treatment: ['create', 'read', 'update', 'delete', 'toggleActive', 'assignWasteType'],
} as const;

export const adminPermissions = {
    parameter: ['create', 'update', 'delete', 'toggleActive'],
    parameterType: ['create', 'update', 'delete'],
    area: ['create', 'update', 'delete', 'toggleActive', 'assignMember'],
    auditLog: ['read'],
    role: ['toggleActive'],
    zone: ['create', 'update', 'delete', 'toggleActive'],
    disposalSite: ['create', 'update', 'delete', 'toggleActive', 'assignWasteType'],
    scale: ['create', 'update', 'delete', 'toggleActive'],
    client: ['create', 'update', 'delete', 'toggleActive'],
    siesa: ['sync', 'read'],
    wasteRequest: ['create', 'read', 'update', 'delete', 'export', 'validateClient', 'manageNotificationSettings'],
    tariff: ['create', 'update', 'delete', 'toggleActive', 'assign'],
    treatment: ['create', 'read', 'update', 'delete', 'toggleActive', 'assignWasteType'],
} as const;

export const memberPermissions = {
    parameter: ['create'],
    parameterType: [],
    area: [],
    wasteRequest: ['create', 'read'],
} as const;
