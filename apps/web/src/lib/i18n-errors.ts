import {
  DELIVERY_PROPOSAL_ALREADY_REVIEWED_MESSAGE,
  DELIVERY_PROPOSAL_AWAITING_SIESA_MESSAGE,
  DELIVERY_PROPOSAL_NOT_CHANGEABLE_MESSAGE,
  DELIVERY_PROPOSAL_PENDING_EXISTS_MESSAGE,
  DISPOSAL_OVER_CAPACITY_MESSAGE_PREFIX,
  DISPOSAL_UNLOAD_ALREADY_CONFIRMED_MESSAGE,
  DISPOSAL_UNLOAD_PENDING_MESSAGE,
  DRIVER_COLLECTION_UNIT_REQUIRED_MESSAGE,
  DRIVER_FIXED_ROUTE_CONFIRM_MESSAGE,
  DRIVER_SERVICE_STALE_STATUS_MESSAGE,
  DEPARTURE_CHECKLIST_REQUIRED_MESSAGE,
  VEHICLE_DEPARTURE_ALREADY_REGISTERED_MESSAGE,
  AXLE_CONFIGURATION_DUPLICATE_MESSAGE,
  VEHICLE_DEPARTURE_REQUIRED_MESSAGE,
  SCHEDULED_SERVICE_FIXED_MESSAGES,
  SCHEDULED_SERVICE_MESSAGE_PREFIXES,
  WASTE_ELIGIBILITY_MESSAGE_PATTERNS,
} from "@repo/shared";

type ErrorContext = {
  code?: string | null;
  status?: number | null;
  field?: string | null;
};

/** Códigos de better-auth -> mensaje seguro en español. */
const AUTH_ERROR_CODE_MAP: Record<string, string> = {
  OFFLINE: "Sin conexión a internet.",
  INVALID_EMAIL_OR_PASSWORD: "Correo/usuario o contraseña incorrectos.",
  INVALID_PASSWORD: "La contraseña no es válida.",
  USER_ALREADY_EXISTS: "Ya existe una cuenta con este correo.",
  USER_NOT_FOUND: "No encontramos una cuenta con esos datos.",
  EMAIL_ALREADY_USED: "Ya existe una cuenta con este correo.",
  EMAIL_NOT_VERIFIED: "Debes verificar tu correo antes de continuar.",
  SESSION_EXPIRED: "Tu sesión expiró. Inicia sesión de nuevo.",
  UNAUTHORIZED_SESSION_NOT_FOUND:
    "Tu sesión no es válida. Inicia sesión de nuevo.",
  ID_FIELD_NOT_FOUND_IN_SESSION:
    "Tu sesión no es válida. Inicia sesión de nuevo.",
  RATE_LIMITED: "Demasiados intentos. Intenta de nuevo más tarde.",
  FAILED_TO_CREATE_USER: "No se pudo crear la cuenta.",
  FAILED_TO_CREATE_SESSION: "No se pudo iniciar sesión.",
  FAILED_TO_SEND_VERIFICATION_EMAIL:
    "No se pudo enviar el correo de verificación.",
  FAILED_TO_SEND_RESET_PASSWORD: "No se pudo enviar el correo de recuperación.",
  INVALID_VERIFICATION_TOKEN:
    "El enlace o código de verificación no es válido.",
  VERIFICATION_TOKEN_EXPIRED: "El enlace de verificación expiró.",
  INVALID_RESET_PASSWORD_TOKEN:
    "El enlace de recuperación no es válido o expiró.",
  RESET_PASSWORD_TOKEN_EXPIRED: "El enlace de recuperación expiró.",
  PASSWORD_TOO_SHORT: "La contraseña es demasiado corta.",
  PASSWORD_TOO_LONG: "La contraseña es demasiado larga.",
  USERNAME_TOO_SHORT: "El nombre de usuario es demasiado corto.",
  USERNAME_TOO_LONG: "El nombre de usuario es demasiado largo.",
  USERNAME_ALREADY_EXISTS: "Ese nombre de usuario ya está en uso.",
  INVALID_TWO_FACTOR_AUTHENTICATION: "El código de verificación no es válido.",
  TWO_FACTOR_AUTHENTICATION_NOT_ENABLED:
    "No tienes la verificación en dos pasos activada.",
  USER_BANNED: "Tu cuenta está suspendida. Contacta al administrador.",
  ADMIN_ONLY: "Esta acción requiere permisos de superadministrador.",
  FORBIDDEN: "No tienes permiso para realizar esta acción.",
  UNAUTHORIZED: "No tienes permiso para realizar esta acción.",
  NOT_ALLOWED: "No tienes permiso para realizar esta acción.",
  FAILED_TO_CREATE_ORGANIZATION: "No se pudo crear la organización.",
  MEMBER_NOT_FOUND: "Ese miembro no existe en la organización.",
  USER_IS_NOT_A_MEMBER: "Ese usuario no es miembro de la organización.",
  ACCOUNT_NOT_LINKED: "La cuenta no está vinculada a un proveedor.",
  CANNOT_DELETE_LAST_ACCOUNT: "No puedes eliminar la última cuenta vinculada.",
  EMAIL_CAN_NOT_BE_UPDATED: "El correo no se puede actualizar.",
  COULDNT_UPDATE_USER: "No se pudo actualizar el usuario.",
};

const FIELD_LABELS: Record<string, string> = {
  requesterDocumentTypeId: "Tipo de documento",
  requesterDocumentNumber: "Número de identificación",
  requesterRut: "RUT",
  requesterName: "Razón social o nombre",
  requesterEmail: "Correo del solicitante",
  requesterPhone: "Teléfono de contacto",
  isPublicUtility: "Empresa de servicios públicos",
  nuapCode: "Código NUAP",
  items: "Residuos",
  wasteTypeId: "Tipo de residuo",
  codigoRunt: "Código RUNT",
  axleConfigurationId: "Configuración de ejes",
  designacion: "Designación",
  numeroEjes: "Número de ejes",
  pesoMaximoKg: "Peso máximo (kg)",
  toleranciaPositivaPct: "Tolerancia positiva (%)",
  approximateQuantity: "Cantidad aproximada",
  measurementUnitId: "Unidad de medida",
  tariffId: "Tarifa",
  tarifaResiduoId: "Tarifa de residuo",
  tarifaVehiculoId: "Tarifa de vehículo",
  tratamientoId: "Tratamiento",
  negotiatedValue: "Valor negociado",
  validFrom: "Vigente desde",
  validUntil: "Vigente hasta",
  treatmentId: "Tratamiento",
  disposalSiteId: "Sitio de disposición",
  requiresTransport: "Transporte",
  vehicleTypeId: "Tipo de vehículo",
  pickupAddress: "Dirección de recolección",
  pickupDepartment: "Departamento de recolección",
  pickupCity: "Ciudad de recolección",
  pickupFrequencyId: "Frecuencia de recolección",
  pickupStartDate: "Fecha de inicio de recolección",
  pickupWeekdays: "Días de recolección",
  observations: "Observaciones",
  dataProcessingAccepted: "Autorización de tratamiento de datos",
  paymentTerms: "Condición de pago",
  creditStudyAuthorized: "Autorización del estudio de crédito",
  status: "Estado",
  reason: "Motivo",
  value: "Valor",
  driverName: "Nombre del conductor",
  pickupDate: "Fecha de recolección",
  serviceDate: "Fecha",
  documentNumber: "Número de identificación",
  documentKind: "Tipo de documento",
  expiresAt: "Fecha de vencimiento",
  crewConfirmed: "Tripulación",
  checklist: "Revisión antes de salir",
  "checklist.documents": "Documentos al día",
  "checklist.maintenance": "Mantenimiento verificado",
  "checklist.fuel": "Combustible completo",
  "checklist.safetyKit": "Kit de seguridad revisado",
  lat: "Ubicación",
  lng: "Ubicación",
};

type PatternRule = { test: RegExp; es?: string };

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const SCHEDULED_SERVICE_PASS_THROUGH_RULES: PatternRule[] = [
  ...SCHEDULED_SERVICE_FIXED_MESSAGES.map((message) => ({
    test: new RegExp(`^${escapeRegExp(message)}$`),
  })),
  ...SCHEDULED_SERVICE_MESSAGE_PREFIXES.map((prefix) => ({
    test: new RegExp(`^${escapeRegExp(prefix)}`),
  })),
];

const SAFE_MESSAGE_PATTERNS: PatternRule[] = [
  ...SCHEDULED_SERVICE_PASS_THROUGH_RULES,
  ...WASTE_ELIGIBILITY_MESSAGE_PATTERNS.map((test) => ({ test })),
  { test: new RegExp(`^${escapeRegExp(DISPOSAL_OVER_CAPACITY_MESSAGE_PREFIX)}`) },
  { test: /^Esta cuenta también pertenece a otra organización o portal\./ },
  { test: /^Este conductor comparte su cuenta con otra organización\./ },
  { test: /^No puedes modificar la cuenta de un superadministrador\.$/ },
  { test: /^Cambia tu propia contraseña desde Seguridad\.$/ },
  { test: /^Esta cuenta es de un cliente del portal/ },
  { test: /^La placa .+ no está registrada en la flota\.$/ },
  { test: /^Esta placa ya está registrada\. Comunícate con .+\.$/ },
  { test: /^Ya existe un conductor con el documento .+\.$/ },
  {
    test: /^No tienes una solicitud sin recogida aceptada con contrato vigente/,
  },
  {
    test: /^El (vehículo|conductor) no pertenece a la flota activa del cliente\.$/,
  },
  {
    test: /^El (vehículo|conductor) pertenece a la flota de un cliente y solo puede usarse/,
  },
  { test: /^La entrega (recurrente )?ya (está en curso o finalizada|terminó)/ },
  {
    test: /^Solo puedes entregar los residuos de la solicitud de referencia\.$/,
  },
  { test: /^Una o más unidades de medida no son válidas\.$/ },
  { test: /^No se puede cotizar: / },
  { test: /^La fecha no puede ser anterior a hoy\.$/ },
  { test: /^Selecciona el conductor de la entrega\.$/ },
  {
    test: /^(La llegada ya fue registrada|No hay entrega programada para este vehículo)\.$/,
  },
  {
    test: /^La configuración de ejes (no existe o está eliminada|no pertenece al tipo de vehículo seleccionado)\.$/,
  },
  { test: /^El tipo de vehículo no existe\.$/ },
  {
    test: /^El servicio ya cambió de estado/i,
    es: DRIVER_SERVICE_STALE_STATUS_MESSAGE,
  },
  {
    test: /^Los servicios de ruta fija se confirman al iniciar la ruta/i,
    es: DRIVER_FIXED_ROUTE_CONFIRM_MESSAGE,
  },
  {
    test: /^Selecciona la unidad de medida de cada residuo/i,
    es: DRIVER_COLLECTION_UNIT_REQUIRED_MESSAGE,
  },
  {
    test: /^Solo puedes (avanzar|registrar la recolección de) servicios programados para hoy\.$/,
  },
  {
    test: /^Ya tienes un servicio en curso\. Complétalo antes de iniciar otro\.$/,
  },
  { test: /^El servicio no puede avanzar desde su estado actual\.$/ },
  { test: /^El servicio ya no está en recolección\.$/ },
  {
    test: /^Solo puedes registrar la recolección de un servicio en recolección\.$/,
  },
  { test: /^Debes adjuntar al menos una evidencia de la recolección\.$/ },
  { test: /^Puedes adjuntar como máximo \d+ evidencias\.$/ },
  { test: /^Las evidencias deben ser imágenes JPG, PNG o WebP\.$/ },
  { test: /^No puedes registrar el mismo tipo de residuo más de una vez\.$/ },
  {
    test: /^Uno o más tipos de residuo no son válidos para tu organización\.$/,
  },
  { test: /^Servicio no encontrado\.$/ },
  { test: /^Viaje no encontrado\.$/ },
  { test: new RegExp(`^${escapeRegExp(VEHICLE_DEPARTURE_REQUIRED_MESSAGE)}$`) },
  {
    test: new RegExp(
      `^${escapeRegExp(VEHICLE_DEPARTURE_ALREADY_REGISTERED_MESSAGE)}$`,
    ),
  },
  {
    test: new RegExp(`^${escapeRegExp(DEPARTURE_CHECKLIST_REQUIRED_MESSAGE)}$`),
  },
  {
    test: new RegExp(`^${escapeRegExp(AXLE_CONFIGURATION_DUPLICATE_MESSAGE)}$`),
  },
  { test: new RegExp(`^${escapeRegExp(DISPOSAL_UNLOAD_PENDING_MESSAGE)}$`) },
  {
    test: new RegExp(
      `^${escapeRegExp(DISPOSAL_UNLOAD_ALREADY_CONFIRMED_MESSAGE)}$`,
    ),
  },
  {
    test: /^Solo (puedes|se puede) confirmar la descarga de un viaje en planta\.$/,
  },
  {
    test: /^Solo se puede registrar la salida de un viaje que está en planta\.$/,
  },
  {
    test: /^Una o más unidades de medida no son válidas para tu organización/i,
    es: "Una o más unidades de medida no son válidas para tu organización. Recarga la pantalla e inténtalo de nuevo.",
  },
  {
    test: /^Esta ruta ya fue iniciada hoy/i,
    es: "Esta ruta ya fue iniciada hoy. No puedes iniciarla dos veces el mismo día.",
  },
  {
    test: /^Esta ruta no está programada para hoy/i,
    es: "Esta ruta no está programada para hoy. Solo puedes iniciar rutas del día.",
  },
  {
    test: /^Debes confirmar la tripulación antes de iniciar la ruta\.?$/i,
    es: "Debes confirmar la tripulación antes de iniciar la ruta.",
  },
  {
    test: /^Confirma que (los documentos|el mantenimiento|el combustible|el kit de seguridad)/i,
    es: "Completa todos los puntos de la revisión antes de iniciar la ruta.",
  },
  {
    test: /^Ruta no encontrada\.?$/i,
    es: "No encontramos esta ruta o ya no la tienes asignada.",
  },
  {
    test: /^No tienes un vehículo asignado/i,
    es: "No tienes un vehículo asignado. Contacta a tu coordinador.",
  },
  {
    test: /^Vehículo no encontrado\.?$/i,
    es: "El vehículo seleccionado no existe.",
  },
  {
    test: /^Debes adjuntar el archivo del documento\.?$/i,
    es: "Adjunta el archivo del documento.",
  },
  {
    test: /^El documento debe ser un archivo PDF, JPG o PNG\.?$/i,
    es: "El documento debe ser un archivo PDF, JPG o PNG.",
  },
  {
    test: /^File too large$/i,
    es: "El archivo supera el tamaño máximo de 10 MB.",
  },
  {
    test: /^La fecha de vencimiento (debe tener el formato|no es una fecha válida|no puede ser anterior)/i,
    es: "Ingresa una fecha de vencimiento válida.",
  },
  {
    test: /^Documento no encontrado\.?$/i,
    es: "El documento no existe o ya fue eliminado.",
  },
  {
    test: /^Tipo de documento de vehículo no válido\.?$/i,
    es: "El tipo de documento del vehículo no es válido.",
  },
  {
    test: /^Debe agregar al menos un residuo\.?$/i,
    es: "Agrega al menos un residuo.",
  },
  {
    test: /^Debe aceptar el Tratamiento de Datos Personales\.?$/i,
    es: "Debes aceptar la Política de Tratamiento de Datos Personales.",
  },
  {
    test: /^El código NUAP es obligatorio/i,
    es: "El código NUAP es obligatorio para empresas prestadoras de servicios públicos.",
  },
  {
    test: /^El RUT es obligatorio/i,
    es: "El RUT es obligatorio cuando el tipo de documento es NIT.",
  },
  {
    test: /^La ciudad de recolección no pertenece/i,
    es: "La ciudad de recolección no pertenece al departamento seleccionado.",
  },
  {
    test: /^La (dirección|ciudad|frecuencia|fecha|fecha de inicio|departamento) de recolección/i,
    es: "Completa los datos de recolección requeridos para el transporte.",
  },
  {
    test: /^Debe seleccionar al menos un día/i,
    es: "Selecciona al menos un día de recolección.",
  },
  {
    test: /^Debe autorizar el estudio de crédito/i,
    es: "Debes autorizar el estudio de crédito para continuar.",
  },
  {
    test: /^Debe indicar un motivo de rechazo\.?$/i,
    es: "Indica un motivo de rechazo.",
  },
  {
    test: /^Debe cargar el archivo del RUT/i,
    es: "Debes cargar el archivo del RUT para continuar.",
  },
  {
    test: /^Ya se registró una respuesta para esta cotización\.?$/i,
    es: "Ya se registró una respuesta para esta cotización.",
  },
  {
    test: /^Solo se puede responder a una solicitud cotizada\.?$/i,
    es: "Esta cotización ya no está disponible para responder.",
  },
  {
    test: /^Cliente nuevo:/i,
    es: "El cliente no está verificado en SIESA. Adjunta los documentos obligatorios para continuar.",
  },
  {
    test: /^Faltan documentos obligatorios:/i,
    es: "Debes adjuntar todos los documentos obligatorios.",
  },
  {
    test: /^Tarifa no válida para este tratamiento\.?$/i,
    es: "La tarifa seleccionada no aplica al tratamiento elegido.",
  },
  {
    test: /^El tratamiento seleccionado no aplica/i,
    es: "El tratamiento seleccionado no aplica al tipo de residuo.",
  },
  {
    test: /^La celda de disposición no corresponde/i,
    es: "El sitio de disposición no corresponde al tipo de residuo seleccionado.",
  },
  {
    test: /^El parque de disposición debe estar activo/i,
    es: "Selecciona un sitio de disposición activo.",
  },
  {
    test: /^Este borrador ya fue utilizado\.?$/i,
    es: "Este borrador ya fue utilizado.",
  },
  {
    test: /^El borrador ha expirado\.?$/i,
    es: "El borrador expiró. Inicia una nueva solicitud.",
  },
  {
    test: /^documentKind es obligatorio\.?$/i,
    es: "Selecciona el tipo de documento.",
  },
  {
    test: /^No se permiten los caracteres/i,
    es: "El texto contiene caracteres no permitidos. Quita los símbolos especiales e inténtalo de nuevo.",
  },
  {
    test: /^Máximo \d+ caracteres\.?$/i,
    es: "El texto supera el máximo de caracteres permitido.",
  },
  {
    test: /^Debe adjuntar un archivo\.?$/i,
    es: "Adjunta un archivo para continuar.",
  },
  {
    test: /^Formato de archivo no permitido: .*Solo se aceptan PDF, JPG, PNG, Word o Excel\.?$/i,
    es: "Formato de archivo no permitido. Solo se aceptan PDF, JPG, PNG, Word o Excel.",
  },
  {
    test: /^Formato de archivo no permitido: .*Solo se aceptan PDF, JPG o PNG\.?$/i,
    es: "Formato de archivo no permitido. Solo se aceptan PDF, JPG o PNG.",
  },
  {
    test: /^El contenido del archivo no corresponde a su formato/i,
    es: "El contenido del archivo no corresponde a su formato. Verifica que no esté dañado o renombrado.",
  },
  {
    test: /^Ya cargaste el máximo de \d+ documentos para este tipo/i,
    es: "Ya cargaste el máximo de documentos permitido para este tipo. Si necesitas cambiar alguno, comunícate con tu asesor comercial.",
  },
  {
    test: /^Ya alcanzaste el máximo de \d+ documentos para esta solicitud/i,
    es: "Ya alcanzaste el máximo de documentos para este tipo. Elimina uno para cargar otro.",
  },
  {
    test: /^Solo se pueden adjuntar documentos mientras la cotización está pendiente de respuesta\.?$/i,
    es: "Solo puedes adjuntar documentos mientras la cotización está pendiente de respuesta.",
  },
  {
    test: /^Debe adjuntar todos los documentos requeridos antes de autorizar la cotización\.?$/i,
    es: "Adjunta todos los documentos requeridos antes de autorizar la cotización.",
  },
  {
    test: /^Tipo de documento no válido: /i,
    es: "El tipo de documento seleccionado no es válido.",
  },
  {
    test: /^An area cannot be its own parent$/i,
    es: "Un área no puede ser su propio padre.",
  },
  {
    test: /^A zone cannot be its own parent$/i,
    es: "Una zona no puede ser su propio padre.",
  },
  {
    test: /^Cyclic (area|zone) hierarchy not allowed$/i,
    es: "La jerarquía no puede contener ciclos.",
  },
  {
    test: /^Parent (area|zone) not found$/i,
    es: "El elemento padre seleccionado no existe.",
  },
  {
    test: /^Disposal site not found$/i,
    es: "El sitio de disposición seleccionado no existe.",
  },
  { test: /^Member not found$/i, es: "El miembro seleccionado no existe." },
  { test: /^Area not found$/i, es: "El área seleccionada no existe." },
  { test: /^Vehicle not found$/i, es: "El vehículo seleccionado no existe." },
  {
    test: /^Ya existe un área con el código/i,
    es: "Ya existe un área con ese código.",
  },
  {
    test: /^Ya existe una zona con el código/i,
    es: "Ya existe una zona con ese código.",
  },
  {
    test: /^Ya existe un cliente con el código/i,
    es: "Ya existe un cliente con ese código.",
  },
  {
    test: /^Ya existe un cliente con el documento/i,
    es: "Ya existe un cliente con ese documento.",
  },
  {
    test: /^Ya existe una báscula con el código/i,
    es: "Ya existe una báscula con ese código.",
  },
  {
    test: /^Ya existe un parámetro con el código/i,
    es: "Ya existe un parámetro con ese código.",
  },
  {
    test: /^Ya existe un tipo de parámetro con el código/i,
    es: "Ya existe un tipo de parámetro con ese código.",
  },
  {
    test: /^Ya existe un tratamiento con el código/i,
    es: "Ya existe un tratamiento con ese código.",
  },
  {
    test: /^Ya existe una tarifa con el nombre/i,
    es: "Ya existe una tarifa con ese nombre.",
  },
  {
    test: /^Correo ya registrado como miembro del equipo\.?/i,
    es: "Ese correo ya es miembro de la organización.",
  },
  ...[
    DELIVERY_PROPOSAL_ALREADY_REVIEWED_MESSAGE,
    DELIVERY_PROPOSAL_AWAITING_SIESA_MESSAGE,
    DELIVERY_PROPOSAL_NOT_CHANGEABLE_MESSAGE,
    DELIVERY_PROPOSAL_PENDING_EXISTS_MESSAGE,
  ].map((message) => ({ test: new RegExp(`^${escapeRegExp(message)}$`) })),
  {
    test: /^Transición de estado no permitida: /,
    es: "Ese cambio de estado no está permitido para la solicitud en su estado actual.",
  },
  { test: /^Debe indicar un motivo para cambiar el estado de la solicitud\.$/ },
  {
    test: /^Un cliente nuevo no puede pasar a pendiente de programación sin estar creado en Siesa\.$/,
  },
  {
    test: /^La solicitud ya tiene un servicio programado; no se puede devolver a cotización\.$/,
  },
  { test: /^Solo aplica a solicitudes pendientes de creación en Siesa\.$/ },
  {
    test: /^El cliente aún no está creado en Siesa\. Sincroniza los clientes con Siesa y vuelve a intentarlo\.$/,
  },
  {
    test: /^No fue posible consultar la cartera del cliente en Siesa; se reintentará en la próxima sincronización\.$/,
  },
  {
    test: /^Solo aplica a solicitudes (bloqueadas|pendientes de cotización|programadas pendientes de confirmación|programadas o en ejecución pendientes de programación)\.$/,
  },
  {
    test: /^Esta acción solo aplica a solicitudes bloqueadas por cartera pendiente\.$/,
  },
  {
    test: /^El cliente no tiene acceso al portal; envíale la invitación antes de cotizar\.$/,
  },
  {
    test: /^Indica en las observaciones el motivo del ajuste al total cotizado\.$/,
  },
  { test: /^Esta solicitud no tiene una entrega pendiente por programar\.$/ },
  {
    test: /^La solicitud debe estar programada y pendiente de programación para aprobar su entrega\.$/,
  },
  {
    test: /^Solo se puede reprogramar la entrega de una solicitud programada( o en ejecución)?\.$/,
  },
  { test: /^Solo aplica a solicitudes sin recogida \(entrega en planta\)\.$/ },
  {
    test: /^(Vehículo \d+: )?La fecha de (entrega|recolección) (no puede ser anterior a hoy|debe estar dentro de la vigencia del contrato( \([^)]+\))?)\.$/,
  },
  {
    test: /^Solo se pueden (gestionar|cancelar) vehículos de una solicitud programada( o en ejecución)?\.$/,
  },
  { test: /^Solo se pueden cerrar solicitudes programadas o en ejecución\.$/ },
  { test: /^Indica el motivo del cierre \(mínimo 5 caracteres\)\.$/ },
  {
    test: /^No se puede cerrar la solicitud: el vehículo .+ está en curso o en báscula\. Espera a que termine o cancélalo\.$/,
  },
  {
    test: /^Digita los kg declarados de: .+\. La cantidad registrada no se puede convertir a kg\.$/,
  },
  { test: /^Los kg declarados deben ser mayores a cero\.$/ },
  {
    test: /^La tolerancia no puede (ser negativa|superar \d+ %)\.$/,
  },
  { test: /^El vehículo debe ser uno de los elegidos en la solicitud\.$/ },
  {
    test: /^Indica la fecha, hora, vehículo y conductor de la entrega en planta\.$/,
  },
  {
    test: /^Las placas del contrato deben ser las de los vehículos elegidos por el cliente\./,
  },
  { test: /^Indica el conductor del vehículo [A-Z0-9-]+\.$/ },
  { test: /^Selecciona (la hora|la fecha)\.$/ },
  { test: /^Solo puedes modificar solicitudes asignadas a ti\.$/ },
];

const MESSAGE_PATTERNS: PatternRule[] = [
  {
    test: /invalid (email|username) or password/i,
    es: "Correo/usuario o contraseña incorrectos.",
  },
  {
    test: /user already exists|already (has |have )?an? account/i,
    es: "Ya existe una cuenta con este correo.",
  },
  { test: /user not found/i, es: "No encontramos una cuenta con esos datos." },
  {
    test: /email not (verified|confirmed)|verify your email|email is not verified/i,
    es: "Debes verificar tu correo antes de continuar.",
  },
  {
    test: /session (expired|not found)|session_token/i,
    es: "Tu sesión expiró. Inicia sesión de nuevo.",
  },
  {
    test: /too many requests|rate.?limit/i,
    es: "Demasiados intentos. Intenta de nuevo más tarde.",
  },
  {
    test: /invalid (verification )?token/i,
    es: "El enlace o código ya no es válido.",
  },
  {
    test: /(verification|reset password) token (expired|is invalid)/i,
    es: "El enlace expiró o no es válido.",
  },
  {
    test: /password (is )?too short/i,
    es: "La contraseña es demasiado corta.",
  },
  { test: /password (is )?too long/i, es: "La contraseña es demasiado larga." },
  {
    test: /invalid two.?factor/i,
    es: "El código de verificación no es válido.",
  },
  {
    test: /(user )?banned/i,
    es: "Tu cuenta está suspendida. Contacta al administrador.",
  },
  {
    test: /username (is )?already (taken|used|exists)/i,
    es: "Ese nombre de usuario ya está en uso.",
  },
  {
    test: /username (is )?too short/i,
    es: "El nombre de usuario es demasiado corto.",
  },
  {
    test: /username (is )?too long/i,
    es: "El nombre de usuario es demasiado largo.",
  },
  {
    test: /forbidden|not allowed|permission denied|not authorized/i,
    es: "No tienes permiso para realizar esta acción.",
  },
  { test: /unauthorized/i, es: "No tienes permiso para realizar esta acción." },
  {
    test: /invalid email|invalid email address/i,
    es: "Escribe un correo electrónico válido.",
  },
  { test: /invalid date|expected date/i, es: "Ingresa una fecha válida." },
  { test: /invalid uuid|expected uuid/i, es: "Selecciona un registro válido." },
  {
    test: /received (undefined|null)|is required|should not be (empty|null|undefined)|cannot be (empty|null|undefined)/i,
    es: "Completa este campo.",
  },
  {
    test: /must not be empty|cannot be empty|empty string/i,
    es: "Completa este campo.",
  },
  { test: /expected string, received/i, es: "Ingresa un valor de texto." },
  { test: /expected number, received/i, es: "Ingresa un número válido." },
  { test: /expected boolean, received/i, es: "Selecciona una opción válida." },
  {
    test: /expected (string|number|date|boolean)/i,
    es: "El tipo de dato ingresado no es válido.",
  },
  {
    test: /invalid option|invalid enum|expected .*one of/i,
    es: "Selecciona una opción válida.",
  },
  { test: /too short/i, es: "El valor es demasiado corto." },
  { test: /too long/i, es: "El valor es demasiado largo." },
  {
    test: /at least \d+|>=\s*\d+/i,
    es: "El valor no alcanza el mínimo permitido.",
  },
  { test: /at most \d+|<=\s*\d+/i, es: "El valor supera el máximo permitido." },
  {
    test: /greater than zero|positive|must be greater than/i,
    es: "Ingresa un valor mayor que cero.",
  },
  {
    test: /invalid (input|value|format)/i,
    es: "El valor ingresado no es válido.",
  },
];

function formatFieldPath(path: string): string {
  const normalized = path.replace(/\[(\d+)\]/g, ".$1").replace(/^\./, "");
  const itemMatch = normalized.match(/^items\.(\d+)(?:\.(.*))?$/);
  if (itemMatch) {
    const suffix = itemMatch[2] ?? "items";
    return `Residuo ${Number(itemMatch[1]) + 1}: ${FIELD_LABELS[suffix] ?? "dato"}`;
  }

  const attributeMatch = normalized.match(
    /^attributeDefinitions\.(\d+)(?:\.(.*))?$/,
  );
  if (attributeMatch) {
    const suffix = attributeMatch[2] ?? "attributeDefinitions";
    return `Atributo ${Number(attributeMatch[1]) + 1}: ${FIELD_LABELS[suffix] ?? "dato"}`;
  }

  return FIELD_LABELS[normalized] ?? "Este campo";
}

function validationFallback(status?: number | null): string {
  if (status === 401) return "Tu sesión expiró. Inicia sesión de nuevo.";
  if (status === 403) return "No tienes permiso para realizar esta acción.";
  if (status === 404) return "No encontramos el recurso solicitado.";
  if (status === 409)
    return "No se pudo guardar porque ya existe un registro con esos datos.";
  if (status && status >= 500)
    return "No se pudo completar la operación. Intenta de nuevo más tarde.";
  if (status === 400 || status === 422)
    return "Revisa los datos ingresados en el formulario.";
  return "No se pudo completar la operación. Intenta de nuevo.";
}

function matchPattern(raw: string, rules: PatternRule[]): string | null {
  const rule = rules.find((candidate) => candidate.test.test(raw));
  if (!rule) return null;
  return rule.es ?? raw;
}

/** Traduce errores de API sin mostrar mensajes internos o datos sensibles. */
export function translateApiMessage(
  raw: string | undefined | null,
  ctx: ErrorContext = {},
): string {
  if (ctx.code) {
    const mapped = AUTH_ERROR_CODE_MAP[ctx.code];
    if (mapped) return mapped;
  }

  const s = (raw ?? "").trim();
  if (!s) return validationFallback(ctx.status);

  const safeMessage = matchPattern(s, SAFE_MESSAGE_PATTERNS);
  if (safeMessage) return safeMessage;

  const translated = matchPattern(s, MESSAGE_PATTERNS);
  if (translated) return translated;

  return validationFallback(ctx.status);
}

type AuthErrorLike = {
  message?: string;
  code?: string;
  status?: number;
} | null;

/** Traduce el objeto `error` que devuelven los métodos de `authClient`. */
export function translateAuthError(error: AuthErrorLike): string | null {
  if (!error) return null;
  return translateApiMessage(error.message, {
    code: error.code,
    status: error.status,
  });
}

/**
 * Traduce issues Zod enviados como `ruta: mensaje` y reemplaza rutas técnicas
 * por etiquetas útiles para formularios, incluyendo elementos de arrays.
 */
export function translateIssueList(issues: string[]): string {
  return issues
    .map((issue) => {
      const idx = issue.indexOf(":");
      if (idx === -1) return translateApiMessage(issue, { status: 400 });

      const path = issue.slice(0, idx).trim();
      const message = translateApiMessage(issue.slice(idx + 1), {
        status: 400,
        field: path,
      });
      return path ? `${formatFieldPath(path)}: ${message}` : message;
    })
    .filter(Boolean)
    .join(" ");
}
