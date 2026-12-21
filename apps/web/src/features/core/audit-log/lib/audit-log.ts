import { formatDateTime } from '@/lib/date-time';
import type { AuditLog } from '@repo/shared';

export type AuditBadgeVariant = 'default' | 'secondary' | 'destructive' | 'outline';

export type AuditChange = { from: unknown; to: unknown };

const ENTITY_TYPE_LABEL: Record<string, string> = {
    Area: 'Área',
    Zone: 'Zona',
    DisposalSite: 'Sitio de disposición',
    WasteType: 'Tipo de residuo',
    DisposalSiteWasteType: 'Tipo de residuo del sitio',
    Scale: 'Báscula',
    Parameter: 'Parámetro',
    ParameterType: 'Tipo de parámetro',
    Member: 'Miembro',
    Role: 'Rol',
    Organization: 'Organización',
    OrganizationIntegration: 'Integración de la organización',
    OrganizationModules: 'Módulos de la organización',
    OrganizationCatalogs: 'Catálogos básicos de la organización',
    OrganizationModule: 'Módulo de la organización',
    OrganizationSupportAccess: 'Acceso de soporte',
    OrganizationBranding: 'Marca de la organización',
    User: 'Usuario',
    UserSession: 'Sesión de usuario',
    SystemSettings: 'Configuración del sistema',
    Client: 'Cliente',
    ClientFleet: 'Flota del cliente',
    ClientGenerator: 'Generador del cliente',
    ClientDelivery: 'Entrega de cliente',
    ClientRecurringDelivery: 'Entrega recurrente del cliente',
    ClientTariff: 'Tarifa de cliente',
    TarifaResiduo: 'Tarifa de residuo',
    TarifaVehiculo: 'Tarifa de vehículo',
    ClienteTarifaResiduo: 'Tarifa de residuo del cliente',
    ClienteTarifaVehiculo: 'Tarifa de vehículo del cliente',
    Treatment: 'Tratamiento',
    TreatmentWasteType: 'Tipo de residuo del tratamiento',
    Tariff: 'Tarifa',
    Vehicle: 'Vehículo',
    VehicleAssignment: 'Asignación de vehículo',
    VehicleTechnicalSheet: 'Hoja de vida del vehículo',
    AxleConfiguration: 'Configuración de ejes',
    Driver: 'Conductor',
    DriverCrewMember: 'Tripulante',
    TransportationCompany: 'Empresa de transporte',
    FixedRoute: 'Ruta fija',
    RouteExclusion: 'Exclusión de ruta',
    DeliveryProposal: 'Propuesta de entrega',
    WasteRequest: 'Solicitud de recolección',
    WasteRequestDraft: 'Borrador de solicitud',
    WasteRequestDocument: 'Documento de solicitud',
    WasteRequestNotificationSettings: 'Configuración de notificaciones',
    SiesaSync: 'Sincronización SIESA',
    ScheduledService: 'Servicio programado',
    DisposalTrip: 'Viaje a disposición final',
    OrganizationWeighingSettings: 'Pesaje en báscula',
    OrganizationSetting: 'Ajustes de la empresa',
    Form: 'Formulario',
    Workflow: 'Flujo de trabajo',
};

const ACTION_LABEL: Record<string, { label: string; variant: AuditBadgeVariant }> = {
    created: { label: 'Creación', variant: 'default' },
    updated: { label: 'Actualización', variant: 'secondary' },
    deleted: { label: 'Eliminación', variant: 'destructive' },
    vehicleReassigned: { label: 'Cambio de vehículo', variant: 'secondary' },
    entryRegistered: { label: 'Pesaje lleno', variant: 'secondary' },
    exitRegistered: { label: 'Salida de báscula', variant: 'secondary' },
    weighingEnabled: { label: 'Pesaje activado', variant: 'default' },
    weighingDisabled: { label: 'Pesaje desactivado', variant: 'destructive' },
    scaleAgentUpdated: { label: 'Conexión de báscula', variant: 'secondary' },
    ticketHeaderUpdated: { label: 'Encabezado del tiquete', variant: 'secondary' },
    allocationAdjusted: { label: 'Ajuste de reparto', variant: 'secondary' },
    unloadConfirmed: { label: 'Descarga confirmada', variant: 'secondary' },
    finalizedByUnload: { label: 'Finalizado por descarga', variant: 'default' },
    finalizedOnEntry: { label: 'Finalizado al ingreso', variant: 'default' },
    clientArrivalRegistered: { label: 'Llegada de cliente', variant: 'secondary' },
    negotiatedFromQuote: { label: 'Tarifa negociada en cotización', variant: 'secondary' },
    executionStarted: { label: 'Inicio de ejecución', variant: 'default' },
    mutated: { label: 'Sincronización', variant: 'secondary' },
};

const FIELD_LABELS: Record<string, string> = {
    name: 'Nombre',
    message: 'Mensaje',
    success: 'Exitoso',
    statusCode: 'Código de estado',
    error: 'Error',
    code: 'Código',
    description: 'Descripción',
    active: 'Activo',
    enabled: 'Activo',
    url: 'URL del agente',
    request: 'Mensaje de lectura',
    aesKey: 'Llave AES',
    aesIv: 'IV AES',
    status: 'Estado',
    role: 'Rol',
    email: 'Correo',
    username: 'Usuario',
    displayUsername: 'Usuario (visible)',
    emailVerified: 'Correo verificado',
    banned: 'Suspendido',
    banReason: 'Motivo de suspensión',
    banExpires: 'Suspensión hasta',
    areaId: 'Área',
    zoneId: 'Zona',
    parentId: 'Elemento padre',
    parameterTypeId: 'Tipo de parámetro',
    disposalSiteId: 'Sitio de disposición',
    clientId: 'Cliente',
    tariffId: 'Tarifa',
    tarifaResiduoId: 'Tarifa de residuo',
    tarifaVehiculoId: 'Tarifa de vehículo',
    tratamientoId: 'Tratamiento',
    negotiatedValue: 'Valor negociado',
    validFrom: 'Vigente desde',
    validUntil: 'Vigente hasta',
    lineValue: 'Valor de la línea',
    transportValue: 'Valor del transporte',
    vehicleTariffValue: 'Valor de tarifa de vehículo',
    treatmentId: 'Tratamiento',
    vehicleTypeId: 'Tipo de vehículo',
    measurementUnitId: 'Unidad de medida',
    wasteTypeId: 'Tipo de residuo',
    value: 'Valor',
    tariffValue: 'Valor de tarifa',
    quotedValue: 'Valor cotizado',
    folio: 'Folio',
    paymentTerms: 'Condición de pago',
    creditStudyAuthorized: 'Estudio de crédito autorizado',
    allowOverdueCarteraActions: 'Permitir acciones con cartera',
    overdueCarteraActionsReason: 'Motivo de acciones con cartera',
    overdueCarteraActionsAt: 'Fecha de acciones con cartera',
    overdueCarteraActionsBy: 'Autorizado por (cartera)',
    dataProcessingAccepted: 'Tratamiento de datos aceptado',
    requesterName: 'Razón social o nombre',
    requesterEmail: 'Correo del solicitante',
    requesterPhone: 'Teléfono de contacto',
    requesterRut: 'RUT',
    requesterDocumentNumber: 'Número de identificación',
    requesterDocumentTypeId: 'Tipo de documento',
    isPublicUtility: 'Empresa de servicios públicos',
    nuapCode: 'Código NUAP',
    requiresTransport: 'Requiere transporte',
    pickupAddress: 'Dirección de recolección',
    pickupDepartment: 'Departamento de recolección',
    pickupCity: 'Ciudad de recolección',
    pickupFrequencyId: 'Frecuencia de recolección',
    pickupStartDate: 'Fecha de inicio de recolección',
    pickupWeekdays: 'Días de recolección',
    pickupDate: 'Fecha de recolección',
    driverName: 'Nombre del conductor',
    observations: 'Observaciones',
    reason: 'Motivo',
    permission: 'Permisos',
    assignedMemberId: 'Miembro asignado',
    scheduledVehicleId: 'Vehículo programado',
    maxLoginAttempts: 'Intentos máximos de inicio de sesión',
    lockoutWindowMinutes: 'Minutos de bloqueo',
    sessionExpirationMinutes: 'Minutos de expiración de sesión',
    passwordMinLength: 'Longitud mínima de contraseña',
    items: 'Residuos',
    pickupLat: 'Latitud de recolección',
    pickupLng: 'Longitud de recolección',
    approximateQuantity: 'Cantidad aproximada',
    quotedAt: 'Fecha de cotización',
    submittedAt: 'Fecha de envío',
    scheduledAt: 'Fecha de programación',
    source: 'Origen',
    requiresUnloadConfirmation: 'Exige confirmar la descarga',
    unloadConfirmationRequired: 'Confirmación de descarga exigida',
    unloadedSource: 'Origen de la descarga',
    channel: 'Canal',
    slug: 'Identificador',
    address: 'Dirección',
    phone: 'Teléfono',
    documentNumber: 'Número de identificación',
    documentKind: 'Tipo de documento',
    plate: 'Placa',
    capacity: 'Capacidad',
    fromVehicleId: 'Vehículo con novedad',
    toVehicleId: 'Vehículo alterno',
    serviceIds: 'Servicios trasladados',
    latitude: 'Latitud',
    longitude: 'Longitud',
    accepted: 'Aceptado',
    accessToken: 'Token de acceso',
    accessTokenExpiresAt: 'Expiración del token de acceso',
    accountId: 'ID de cuenta',
    accountingEmails: 'Correos de contabilidad',
    accuracyM: 'Precisión (m)',
    action: 'Acción',
    activatedAt: 'Activado el',
    activeOrganizationId: 'Organización activa',
    actorUserId: 'ID del actor',
    admissionDate: 'Fecha de admisión',
    agreedValue: 'Valor acordado',
    allocatedNetWeight: 'Peso neto asignado',
    allowsLoop: 'Permite ciclo',
    annualIncreasePercent: 'Incremento anual (%)',
    arl: 'ARL',
    nombres: 'Nombres',
    apellidos: 'Apellidos',
    identificacion: 'Identificación',
    arrivedAt: 'Llegada',
    attempts: 'Intentos',
    attributes: 'Atributos',
    authGradientFrom: 'Color inicial del degradado',
    authGradientTo: 'Color final del degradado',
    axleConfigurationId: 'Configuración de ejes',
    backupCodes: 'Códigos de respaldo',
    billingEmail: 'Correo de facturación',
    body: 'Contenido',
    bodyType: 'Tipo de carrocería',
    boundary: 'Límite geográfico',
    brand: 'Marca',
    cancelReason: 'Motivo de cancelación',
    cancelledAt: 'Cancelado el',
    capacityKg: 'Capacidad (kg)',
    capacityM3: 'Capacidad (m³)',
    cardFileName: 'Archivo de tarjeta de circulación',
    cardMimeType: 'Tipo de archivo de tarjeta',
    cardStoragePath: 'Ruta del archivo de tarjeta',
    cardUploadedAt: 'Carga de tarjeta',
    carrierId: 'Empresa de transporte',
    carteraCheckFailed: 'Falló la verificación de cartera',
    carteraCheckedAt: 'Verificación de cartera el',
    carteraHasOverdue: 'Cartera vencida',
    carteraOverdueApproved: 'Cartera vencida aprobada',
    changedAt: 'Cambiado el',
    changedByUserId: 'Cambiado por',
    chassisNumber: 'Número de chasis',
    checkKey: 'Clave de verificación',
    checkedAt: 'Verificado el',
    checkedByUserId: 'Verificado por',
    checklist: 'Lista de chequeo',
    city: 'Ciudad',
    client: 'Cliente',
    clientName: 'Nombre del cliente',
    clientTariffId: 'Tarifa de cliente',
    closeSuggestedAt: 'Cierre sugerido el',
    closeTolerancePercent: 'Tolerancia de cierre (%)',
    closedAt: 'Cerrado el',
    closedByUserId: 'Cerrado por',
    closedReason: 'Motivo de cierre',
    codigoRunt: 'Código RUNT',
    collectionNotifiedAt: 'Notificación de recolección',
    color: 'Color',
    commercialEmails: 'Correos comerciales',
    companyId: 'Empresa',
    completedAt: 'Completado el',
    completedByDriverId: 'Completado por el conductor',
    config: 'Configuración',
    confirmedAt: 'Confirmado el',
    consecutive: 'Consecutivo',
    consumedAt: 'Consumido el',
    contact: 'Contacto',
    contractDocumentId: 'Documento del contrato',
    contractDurationMonths: 'Duración del contrato (meses)',
    contractEndDate: 'Fin del contrato',
    contractStartDate: 'Inicio del contrato',
    contractType: 'Tipo de contrato',
    country: 'País',
    countryCode: 'Código de país',
    createdFixedRouteId: 'Ruta fija creada',
    creditLimit: 'Cupo de crédito',
    creditStatus: 'Estado de cartera',
    creditStudyAt: 'Fecha del estudio de crédito',
    creditStudyBy: 'Estudio de crédito por',
    creditStudyReason: 'Motivo del estudio de crédito',
    crew: 'Tripulación',
    data: 'Datos',
    date: 'Fecha',
    dateReviewNeeded: 'Revisión de fecha requerida',
    daysDelinquent: 'Días en mora',
    declaredKg: 'Kg declarados',
    declaredQuantity: 'Cantidad declarada',
    defaultMeasurementUnitId: 'Unidad de medida predeterminada',
    deliveredKg: 'Kg entregados',
    deliveryDate: 'Fecha de entrega',
    deliveryWindowId: 'Ventana de entrega',
    deparment: 'Departamento',
    departedAt: 'Salida',
    department: 'Departamento',
    designacion: 'Designación',
    displayOrder: 'Orden',
    disposalSite: 'Sitio de disposición',
    document: 'Documento',
    documentTypeId: 'Tipo de documento',
    domiciliary: 'Domiciliario',
    doors: 'Puertas',
    draftId: 'Borrador',
    driver: 'Conductor',
    driverDocument: 'Documento del conductor',
    driverId: 'Conductor',
    durationMinutes: 'Duración (minutos)',
    economicActivity: 'Actividad económica',
    effectKey: 'Clave de efecto',
    endDate: 'Fecha de fin',
    endTime: 'Hora de fin',
    engineDisplacementCc: 'Cilindraje (cc)',
    engineNumber: 'Número de motor',
    entityId: 'ID del registro',
    entityType: 'Tipo de entidad',
    entryAt: 'Ingreso',
    entryByMemberId: 'Ingreso registrado por',
    entryScaleId: 'Báscula de ingreso',
    entryWeight: 'Peso de ingreso',
    environmentalAuthorityNum: 'Número de autoridad ambiental',
    estimatedLoad: 'Carga estimada',
    exitAt: 'Salida',
    exitByMemberId: 'Salida registrada por',
    exitScaleId: 'Báscula de salida',
    exitWeight: 'Peso de salida',
    expiresAt: 'Expira el',
    externalDocumentId: 'ID de documento externo',
    externalRequestId: 'ID de solicitud externa',
    extractedByOcr: 'Extraído por OCR',
    failedLoginCount: 'Intentos fallidos de inicio de sesión',
    failedVerificationCount: 'Intentos fallidos de verificación',
    fileName: 'Nombre del archivo',
    fixedRouteId: 'Ruta fija',
    fixedRouteStopId: 'Parada de ruta',
    formId: 'Formulario',
    formVersionId: 'Versión del formulario',
    frequencyId: 'Frecuencia',
    fromCode: 'Código anterior',
    fromStatus: 'Estado anterior',
    fromTime: 'Hora de inicio',
    fuelType: 'Tipo de combustible',
    generadorId: 'Generador',
    generationId: 'Generación de tarifas',
    generatorDocument: 'Documento del generador',
    generatorId: 'Generador',
    generatorName: 'Nombre del generador',
    hazardous: 'Peligroso',
    heading: 'Rumbo',
    helpText: 'Texto de ayuda',
    idAssignedMember: 'Miembro asignado',
    idToken: 'Token de identidad',
    idempotencyKey: 'Clave de idempotencia',
    identifier: 'Identificador',
    image: 'Imagen',
    impersonatedBy: 'Suplantado por',
    internalCode: 'Código interno',
    invitedAt: 'Invitado el',
    inviterId: 'Invitado por',
    ipAddress: 'Dirección IP',
    isActive: 'Activo',
    isBusinessAgent: 'Agente de comercio exterior',
    isCheckEnabled: 'Chequeo habilitado',
    isClientDelivery: 'Entrega a cliente',
    isDefault: 'Predeterminado',
    isFinal: 'Estado final',
    isHospital: 'Hospital',
    isInitial: 'Estado inicial',
    isOwnFleet: 'Flota propia',
    isPrincipal: 'Principal',
    isRouteSheet: 'Hoja de ruta',
    isShip: 'Barco',
    isSystem: 'Sistema',
    issueDate: 'Fecha de expedición',
    itemTypeId: 'Tipo de residuo',
    key: 'Clave',
    label: 'Etiqueta',
    lastError: 'Último error',
    lastSyncError: 'Último error de sincronización',
    lastSyncErrorAt: 'Última sincronización con error',
    lastSyncSuccessAt: 'Última sincronización exitosa',
    lastValue: 'Último valor',
    lat: 'Latitud',
    layout: 'Diseño',
    legalRepresentative: 'Representante legal',
    legalRepresentativeDocument: 'Documento del representante legal',
    legalRepresentativeDocumentPlace: 'Lugar de expedición del documento del representante legal',
    licenseNumber: 'Número de licencia',
    line: 'Línea',
    listTariffValue: 'Valor de tarifa de lista',
    listValue: 'Valor de lista',
    listVehicleTariffValue: 'Valor de tarifa de vehículo de lista',
    lng: 'Longitud',
    location: 'Ubicación',
    locationId: 'Ubicación',
    lockMeasurementUnit: 'Bloquear unidad de medida',
    lockedUntil: 'Bloqueado hasta',
    logo: 'Logo',
    mainPath: 'Ruta principal',
    manifestNumber: 'Número de manifiesto',
    manualTrips: 'Viajes manuales',
    maxCapacity: 'Capacidad máxima',
    members: 'Miembros',
    messageId: 'ID del mensaje',
    metadata: 'Metadatos',
    mimeType: 'Tipo de archivo',
    modelYear: 'Año del modelo',
    modules: 'Módulos',
    negate: 'Negar',
    netWeight: 'Peso neto',
    nextAttemptAt: 'Siguiente intento',
    nit: 'NIT',
    note: 'Nota',
    notes: 'Notas',
    notificationEmail: 'Correo de notificación',
    notificationSentAt: 'Notificación enviada el',
    numberDocument: 'Número de documento',
    numeroEjes: 'Número de ejes',
    options: 'Opciones',
    order: 'Orden',
    orderId: 'Solicitud',
    orderLineId: 'Línea de solicitud',
    ordinary: 'Ordinario',
    organization: 'Organización',
    originAddress: 'Dirección de origen',
    originId: 'Origen',
    originalName: 'Nombre original',
    outsideWindow: 'Fuera de ventana',
    overageNotifiedAt: 'Exceso notificado el',
    ownerIdentification: 'Identificación del propietario',
    ownerName: 'Nombre del propietario',
    ownerPartyId: 'Propietario',
    params: 'Parámetros',
    particleColor: 'Color de partículas',
    password: 'Contraseña',
    pendienteDeProgramacion: 'Pendiente de programación',
    pendingItems: 'Elementos pendientes',
    pesoMaximoKg: 'Peso máximo (kg)',
    pickupTime: 'Hora de recogida',
    position: 'Posición',
    powerHp: 'Potencia (HP)',
    priority: 'Prioridad',
    progressUpdatedAt: 'Progreso actualizado el',
    proposalId: 'Propuesta',
    proposedAt: 'Propuesto el',
    proposedByUserId: 'Propuesto por',
    proposedDate: 'Fecha propuesta',
    proposedDriverId: 'Conductor propuesto',
    proposedTime: 'Hora propuesta',
    proposedVehicleId: 'Vehículo propuesto',
    proposedWindowEndDate: 'Fin propuesto de ventana',
    proposedWindowEndTime: 'Hora de fin propuesta',
    provider: 'Proveedor',
    providerId: 'Proveedor',
    publishedAt: 'Publicado el',
    publishedByUserId: 'Publicado por',
    quantity: 'Cantidad',
    queuedAt: 'Encolado el',
    quoteDocumentId: 'Documento de cotización',
    quoteObservations: 'Observaciones de cotización',
    quoteRespondedAt: 'Respuesta a cotización el',
    quoteVatRate: 'Tarifa de IVA (%)',
    quoteVatValue: 'Valor de IVA',
    readAt: 'Leído el',
    recipients: 'Destinatarios',
    recordedAt: 'Registrado el',
    recordedByMemberId: 'Registrado por',
    recurringFrom: 'Recurrente desde',
    recurringTo: 'Recurrente hasta',
    recurringWeekdays: 'Días recurrentes',
    referenceWasteRequestId: 'Solicitud de referencia',
    refreshToken: 'Token de actualización',
    refreshTokenExpiresAt: 'Expiración del token de actualización',
    registrationDate: 'Fecha de registro',
    rejected: 'Rechazado',
    rejectionReason: 'Motivo de rechazo',
    replacesDeliveryWindowId: 'Reemplaza ventana de entrega',
    replacesFixedRouteId: 'Reemplaza ruta fija',
    replacesScheduledServiceId: 'Reemplaza servicio programado',
    requestId: 'ID de solicitud',
    requestSequence: 'Secuencia de solicitudes',
    requestedKg: 'Kg solicitados',
    required: 'Obligatorio',
    requirementId: 'Requisito',
    requirementsSnapshot: 'Requisitos',
    requiresExitWeighing: 'Exigir pesaje de salida',
    requiresReason: 'Requiere motivo',
    rescheduledServiceId: 'Servicio reprogramado',
    respelCode: 'Código RESPEL',
    reviewAdjusted: 'Revisión ajustada',
    reviewedAt: 'Revisado el',
    reviewedByMemberId: 'Revisado por',
    revokedAt: 'Revocado el',
    revokedByUserId: 'Revocado por',
    schedule: 'Horario',
    scheduledServiceId: 'Servicio programado',
    scheduledServiceResultId: 'Resultado del servicio',
    scope: 'Alcance',
    scopeKey: 'Clave de alcance',
    secret: 'Secreto',
    sentAt: 'Enviado el',
    serialNumber: 'Número de serie',
    servedRequestsCount: 'Solicitudes atendidas',
    serviceDate: 'Fecha de servicio',
    serviceNumber: 'Número de servicio',
    serviceTime: 'Hora de servicio',
    serviceType: 'Tipo de servicio',
    servicesAttendedCount: 'Servicios atendidos',
    shortfallNotifiedAt: 'Faltante notificado el',
    sidebarLayout: 'Diseño de la barra lateral',
    siesaVerified: 'Verificado en Siesa',
    signedContractDocumentId: 'Documento de contrato firmado',
    sizeBytes: 'Tamaño (bytes)',
    speedKmh: 'Velocidad (km/h)',
    stageEntryChangeId: 'Cambio de entrada',
    startDate: 'Fecha de inicio',
    startTime: 'Hora de inicio',
    startedAt: 'Iniciado el',
    stateCode: 'Código de estado',
    statusChangeId: 'Cambio de estado',
    statusChangedAt: 'Estado cambiado el',
    statusChangedBy: 'Estado cambiado por',
    statusReason: 'Motivo del estado',
    storagePath: 'Ruta de almacenamiento',
    subject: 'Asunto',
    submittedById: 'Enviado por',
    supersededAt: 'Reemplazado el',
    supersededById: 'Reemplazado por',
    tareWeight: 'Tara',
    template: 'Plantilla',
    templateCode: 'Código de plantilla',
    templateVersion: 'Versión de plantilla',
    ticketNumber: 'Número de tiquete',
    title: 'Título',
    to: 'Hasta',
    toCode: 'Código nuevo',
    toStatus: 'Estado nuevo',
    toTime: 'Hora de fin',
    token: 'Token',
    tolerance: 'Tolerancia',
    toleranciaPositivaPct: 'Tolerancia positiva (%)',
    transitAuthority: 'Autoridad de tránsito',
    transitionId: 'Transición',
    transportationCompany: 'Empresa de transporte',
    transportationCompanyId: 'Empresa de transporte',
    tripId: 'Viaje',
    tripNumber: 'Número de viaje',
    tripStopLineId: 'Línea de servicio',
    tripsCount: 'Número de viajes',
    twoFactorEnabled: 'Verificación en dos pasos',
    type: 'Tipo',
    typeDocument: 'Tipo de documento',
    unloadLat: 'Latitud de descarga',
    unloadLng: 'Longitud de descarga',
    unloadedAt: 'Descargado el',
    unloadedByDriverId: 'Descargado por el conductor',
    unloadedByMemberId: 'Descargado por',
    updatedByUserId: 'Actualizado por',
    uploadedAt: 'Cargado el',
    uploadedByUserId: 'Cargado por',
    userAgent: 'Navegador',
    userId: 'Usuario',
    validationType: 'Tipo de validación',
    valueUpdatedAt: 'Valor actualizado el',
    vehicle: 'Vehículo',
    vehicleClass: 'Clase de vehículo',
    vehicleId: 'Vehículo',
    vehicleType: 'Tipo de vehículo',
    verified: 'Verificado',
    version: 'Versión',
    versionId: 'Versión',
    vin: 'VIN',
    visibleWhen: 'Visible cuando',
    wasteRequestId: 'Solicitud de recolección',
    wasteType: 'Tipo de residuo',
    wasteTypes: 'Tipos de residuo',
    weekday: 'Día de la semana',
    weekdays: 'Días de la semana',
    weighingEntryId: 'Ingreso de pesaje',
    windowEndDate: 'Fin de ventana',
    windowEndTime: 'Hora de fin de ventana',
    windowId: 'Ventana',
    workflowId: 'Flujo de trabajo',
    workflowVersionId: 'Versión del flujo de trabajo',
    zone: 'Zona',
};

const VALUE_LABELS: Record<string, string> = {
    AL_DIA: 'Al día',
    CREDITO: 'Crédito',
    CONTADO: 'Contado',
};

const WEEKDAY_LABEL: Record<string, string> = {
    MONDAY: 'Lunes',
    TUESDAY: 'Martes',
    WEDNESDAY: 'Miércoles',
    THURSDAY: 'Jueves',
    FRIDAY: 'Viernes',
    SATURDAY: 'Sábado',
    SUNDAY: 'Domingo',
};

const ISO_DATE = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}|$)/;

export function entityLabel(entityType: string): string {
    return ENTITY_TYPE_LABEL[entityType] ?? entityType;
}

export function actionInfo(action: string): { label: string; variant: AuditBadgeVariant } {
    const parts = action.split('.');
    const verb = parts[parts.length - 1] ?? action;
    return ACTION_LABEL[verb] ?? { label: action, variant: 'outline' };
}

export function fieldLabel(field: string): string {
    if (FIELD_LABELS[field]) return FIELD_LABELS[field];
    const spaced = field.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase());
    return spaced.trim();
}

const OPAQUE_ID = /^[0-9A-Z]{20,32}$/i;

export type AuditValueNode =
    | { kind: 'text'; text: string; muted?: boolean }
    | { kind: 'id'; short: string; full: string }
    | { kind: 'fields'; fields: [string, AuditValueNode][] }
    | { kind: 'list'; items: AuditValueNode[] };

export function isEmptyAuditValue(value: unknown): boolean {
    if (value === null || value === undefined || value === '') return true;
    if (Array.isArray(value)) return value.length === 0;
    if (typeof value === 'object') return Object.keys(value as object).length === 0;
    return false;
}

function formatPrimitive(value: string | number | boolean): string {
    if (typeof value === 'boolean') return value ? 'Sí' : 'No';
    if (typeof value === 'number') return value.toLocaleString('es-CO');

    if (WEEKDAY_LABEL[value]) return WEEKDAY_LABEL[value];
    if (VALUE_LABELS[value]) return VALUE_LABELS[value];
    if (ISO_DATE.test(value)) {
        if (value.length <= 10) {
            const [year, month, day] = value.split('-').map(Number);
            const local = new Date(year, month - 1, day);
            if (!Number.isNaN(local.getTime())) return local.toLocaleDateString('es-CO');
        }
        const parsed = new Date(value);
        if (!Number.isNaN(parsed.getTime())) return formatDateTime(parsed);
    }
    return value;
}

export function describeAuditValue(value: unknown): AuditValueNode {
    if (isEmptyAuditValue(value)) return { kind: 'text', text: '—', muted: true };

    if (typeof value === 'string' && OPAQUE_ID.test(value)) {
        return { kind: 'id', short: `…${value.slice(-6)}`, full: value };
    }

    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
        return { kind: 'text', text: formatPrimitive(value) };
    }

    if (Array.isArray(value)) {
        const isFlat = value.every(
            (item) => item === null || typeof item !== 'object',
        );
        if (isFlat) {
            return {
                kind: 'text',
                text: value
                    .filter((item) => !isEmptyAuditValue(item))
                    .map((item) => formatPrimitive(item as string | number | boolean))
                    .join(', '),
            };
        }
        return { kind: 'list', items: value.map(describeAuditValue) };
    }

    if (typeof value === 'object') {
        return {
            kind: 'fields',
            fields: Object.entries(value as Record<string, unknown>)
                .filter(([, item]) => !isEmptyAuditValue(item))
                .map(([key, item]) => [key, describeAuditValue(item)]),
        };
    }

    return { kind: 'text', text: String(value) };
}

export function formatAuditValue(value: unknown): string {
    const node = describeAuditValue(value);
    if (node.kind === 'text') return node.text;
    if (node.kind === 'id') return node.short;
    if (node.kind === 'list') return `${node.items.length} elemento(s)`;
    return node.fields.map(([key]) => fieldLabel(key)).join(', ');
}

type AuditMetadata = {
    changes?: Record<string, AuditChange>;
    before?: Record<string, unknown>;
    after?: Record<string, unknown>;
    body?: Record<string, unknown>;
    result?: Record<string, unknown>;
};

export function auditMetadata(entry: AuditLog): AuditMetadata {
    return (entry.metadata ?? {}) as AuditMetadata;
}

export function auditChanges(entry: AuditLog): [string, AuditChange][] {
    const { changes } = auditMetadata(entry);
    if (!changes) return [];
    return Object.entries(changes);
}

export function auditSnapshot(entry: AuditLog): [string, unknown][] {
    const metadata = auditMetadata(entry);
    const source = metadata.after ?? metadata.before ?? metadata.body ?? metadata.result;
    if (!source || typeof source !== 'object') return [];
    return Object.entries(source);
}

export function auditDisplayName(entry: AuditLog): string | null {
    const metadata = auditMetadata(entry);
    const source = metadata.after ?? metadata.before ?? metadata.body ?? metadata.result;
    if (source && typeof source === 'object') {
        for (const key of ['name', 'folio', 'code', 'title']) {
            const value = (source as Record<string, unknown>)[key];
            if (typeof value === 'string' && value.trim()) return value;
        }
    }

    const changes = auditMetadata(entry).changes;
    if (changes) {
        for (const key of ['name', 'folio', 'code', 'title']) {
            const change = changes[key];
            if (change && typeof change.to === 'string' && change.to.trim()) return change.to;
        }
    }

    return null;
}

export function auditChangeSummary(entry: AuditLog): string | null {
    const changes = auditChanges(entry);
    if (changes.length === 0) return null;
    const names = changes.slice(0, 2).map(([field]) => fieldLabel(field).toLowerCase());
    const rest = changes.length - names.length;
    return rest > 0 ? `${names.join(', ')} +${rest}` : names.join(', ');
}
