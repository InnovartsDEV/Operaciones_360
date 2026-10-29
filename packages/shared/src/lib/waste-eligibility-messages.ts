export const CLIENT_WITHOUT_WASTE_TYPES_MESSAGE =
    'El cliente no tiene residuos habilitados (tarifas vigentes). Configura sus tarifas.';

export function wasteTypeNotAllowedMessage(wasteTypeName: string, clientName: string): string {
    return `El residuo ${wasteTypeName} no está habilitado para el cliente ${clientName} (sin tarifa vigente).`;
}

export function ordinaryWasteBlockedMessage(clientName: string, wasteTypeName: string): string {
    return `El cliente ${clientName} no es domiciliario: no puede entregar residuos ordinarios (${wasteTypeName}).`;
}

export const WASTE_ELIGIBILITY_MESSAGE_PATTERNS: readonly RegExp[] = [
    /^El cliente no tiene residuos habilitados \(tarifas vigentes\)\. Configura sus tarifas\.$/,
    /^El residuo .+ no está habilitado para el cliente .+ \(sin tarifa vigente\)\.$/,
    /^El cliente .+ no es domiciliario: no puede entregar residuos ordinarios \(.+\)\.$/,
];
