
export const customStatement = {
    member: ['create', 'update', 'delete', 'updateUser', 'setPassword'],
    parameter: ['create', 'update', 'delete', 'toggleActive'],
    parameterType: ['create', 'update', 'delete'],
    area: ['create', 'update', 'delete', 'toggleActive', 'assignMember'],
    auditLog: ['read'],
    organizationSettings: ['read', 'updateSequences', 'updateTicket', 'updateDriverApp'],
    role: ['read', 'toggleActive'],
    zone: ['create', 'update', 'delete', 'toggleActive'],
    disposalSite: ['create', 'update', 'delete', 'toggleActive'],
    wasteType: ['create', 'update', 'delete', 'toggleActive'],
    axleConfiguration: ['create', 'update', 'delete', 'toggleActive'],
    scale: ['create', 'update', 'delete', 'toggleActive'],
    client: ['create', 'update', 'delete', 'toggleActive', 'invitePortal', 'creditStudy', 'allowOverdueCartera'],
    siesa: ['sync', 'read'],
    wasteRequest: ['create', 'read', 'update', 'delete', 'export', 'validateClient', 'manageNotificationSettings', 'decideCartera', 'assignMember', 'manageDocuments', 'negotiateTariff', 'reopen'],
    deliveryProposal: ['read', 'approve'],
    tariff: ['create', 'update', 'delete', 'toggleActive', 'assign'],
    treatment: ['create', 'read', 'update', 'delete', 'toggleActive', 'assignWasteType'],
    vehicle: ['create', 'update', 'delete', 'toggleActive'],
    driver: ['create', 'update', 'delete', 'toggleActive', 'invitePortal'],
    transportationCompany: ['create', 'update', 'delete', 'toggleActive'],
    vehicleAssignment: ['create', 'update', 'delete', 'toggleActive'],
    fixedRoute: ['create', 'read', 'update', 'delete', 'toggleActive', 'exclude', 'reassignVehicle'],
    scheduledService: ['create', 'read', 'update', 'delete', 'updateStatus', 'updatePriority', 'recordResult', 'viewEvidence'],
    weighing: ['read', 'registerEntry', 'registerExit', 'adjustAllocation'],
    form: ['create', 'update', 'delete', 'toggleActive', 'publish', 'manageFields'],
    formSubmission: ['create', 'read'],
    reports: ['read'],
    workflow: ['read', 'update', 'publish'],
    notification: ['read'],
    plantillas: ['read', 'create', 'update', 'approve', 'publish', 'manageAssets', 'delete'],
    documentos: ['generate', 'read', 'void', 'manageSeries'],
    fragmentos: ['read', 'create', 'publish'],
    bloques: ['read', 'create', 'publish'],
    cargos: ['read', 'create', 'update', 'delete'],
    categorias: ['read', 'create', 'update', 'delete', 'associateTemplates'],
} as const;

export const adminPermissions = {
    member: ['create', 'update', 'delete', 'updateUser', 'setPassword'],
    parameter: ['create', 'update', 'delete', 'toggleActive'],
    parameterType: ['create', 'update', 'delete'],
    area: ['create', 'update', 'delete', 'toggleActive', 'assignMember'],
    auditLog: ['read'],
    organizationSettings: ['read', 'updateSequences', 'updateTicket', 'updateDriverApp'],
    role: ['read', 'toggleActive'],
    zone: ['create', 'update', 'delete', 'toggleActive'],
    disposalSite: ['create', 'update', 'delete', 'toggleActive'],
    wasteType: ['create', 'update', 'delete', 'toggleActive'],
    axleConfiguration: ['create', 'update', 'delete', 'toggleActive'],
    scale: ['create', 'update', 'delete', 'toggleActive'],
    client: ['create', 'update', 'delete', 'toggleActive', 'invitePortal', 'creditStudy', 'allowOverdueCartera'],
    siesa: ['sync', 'read'],
    wasteRequest: ['create', 'read', 'update', 'delete', 'export', 'validateClient', 'manageNotificationSettings', 'decideCartera', 'assignMember', 'manageDocuments', 'negotiateTariff', 'reopen'],
    deliveryProposal: ['read', 'approve'],
    tariff: ['create', 'update', 'delete', 'toggleActive', 'assign'],
    treatment: ['create', 'read', 'update', 'delete', 'toggleActive', 'assignWasteType'],
    vehicle: ['create', 'update', 'delete', 'toggleActive'],
    driver: ['create', 'update', 'delete', 'toggleActive', 'invitePortal'],
    transportationCompany: ['create', 'update', 'delete', 'toggleActive'],
    vehicleAssignment: ['create', 'update', 'delete', 'toggleActive'],
    fixedRoute: ['create', 'read', 'update', 'delete', 'toggleActive', 'exclude', 'reassignVehicle'],
    scheduledService: ['create', 'read', 'update', 'delete', 'updateStatus', 'updatePriority', 'recordResult', 'viewEvidence'],
    weighing: ['read', 'registerEntry', 'registerExit', 'adjustAllocation'],
    form: ['create', 'update', 'delete', 'toggleActive', 'publish', 'manageFields'],
    formSubmission: ['create', 'read'],
    reports: ['read'],
    workflow: ['read'],
    notification: ['read'],
    plantillas: ['read', 'create', 'update', 'approve', 'publish', 'manageAssets', 'delete'],
    documentos: ['generate', 'read', 'void', 'manageSeries'],
    fragmentos: ['read', 'create', 'publish'],
    bloques: ['read', 'create', 'publish'],
    cargos: ['read', 'create', 'update', 'delete'],
    categorias: ['read', 'create', 'update', 'delete', 'associateTemplates'],
} as const;

export function resolveGrantedPermissions(
    roles: { name: string; permission: Record<string, string[]> | null }[],
    memberRole: string | null | undefined,
): Set<string> {
    const granted = new Set<string>();
    if (!memberRole) return granted;
    const roleNames = memberRole.split(',');
    for (const role of roles) {
        if (!roleNames.includes(role.name)) continue;
        for (const [resource, actions] of Object.entries(role.permission ?? {})) {
            for (const action of actions) granted.add(`${resource}:${action}`);
        }
    }
    return granted;
}

export const memberPermissions = {
    parameter: ['create'],
    parameterType: [],
    area: [],
    wasteRequest: ['create', 'read'],
    vehicle: [],
    driver: [],
    transportationCompany: [],
    vehicleAssignment: [],
    fixedRoute: [],
    scheduledService: [],
    form: [],
    formSubmission: ['create', 'read'],
    reports: [],
} as const;

export const comercialPermissions = {
    wasteRequest: ['create', 'read', 'update', 'export', 'validateClient', 'decideCartera', 'assignMember', 'manageDocuments', 'negotiateTariff'],
    deliveryProposal: ['read', 'approve'],
    client: ['create', 'update', 'invitePortal'],
    treatment: ['read'],
    formSubmission: ['create', 'read'],
    reports: ['read'],
    notification: ['read'],
    plantillas: ['read'],
} as const;

export const basculaPermissions = {
    weighing: ['read', 'registerEntry', 'registerExit'],
    treatment: ['read'],
} as const;
