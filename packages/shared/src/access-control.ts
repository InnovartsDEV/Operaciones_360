
export const customStatement = {
    member: ['create', 'update', 'delete', 'updateUser', 'setPassword'],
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
    wasteRequest: ['create', 'read', 'update', 'delete', 'export', 'validateClient', 'manageNotificationSettings', 'decideCartera', 'assignMember'],
    tariff: ['create', 'update', 'delete', 'toggleActive', 'assign'],
    treatment: ['create', 'read', 'update', 'delete', 'toggleActive', 'assignWasteType'],
    vehicle: ['create', 'update', 'delete', 'toggleActive'],
    fixedRoute: ['create', 'update', 'delete', 'toggleActive', 'exclude'],
} as const;

export const adminPermissions = {
    member: ['create', 'update', 'delete', 'updateUser', 'setPassword'],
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
    wasteRequest: ['create', 'read', 'update', 'delete', 'export', 'validateClient', 'manageNotificationSettings', 'decideCartera', 'assignMember'],
    tariff: ['create', 'update', 'delete', 'toggleActive', 'assign'],
    treatment: ['create', 'read', 'update', 'delete', 'toggleActive', 'assignWasteType'],
    vehicle: ['create', 'update', 'delete', 'toggleActive'],
    fixedRoute: ['create', 'update', 'delete', 'toggleActive', 'exclude'],
} as const;

export const memberPermissions = {
    parameter: ['create'],
    parameterType: [],
    area: [],
    wasteRequest: ['create', 'read'],
    vehicle: [],
    fixedRoute: [],
} as const;
