import type { FormFieldType } from '@repo/shared';

export const FIELD_TYPE_META: Record<FormFieldType, { label: string; hasOptions: boolean; answerable: boolean }> = {
    SHORT_TEXT: { label: 'Texto corto', hasOptions: false, answerable: true },
    LONG_TEXT: { label: 'Párrafo', hasOptions: false, answerable: true },
    NUMBER: { label: 'Número', hasOptions: false, answerable: true },
    EMAIL: { label: 'Correo electrónico', hasOptions: false, answerable: true },
    SELECT: { label: 'Lista desplegable', hasOptions: true, answerable: true },
    MULTI_SELECT: { label: 'Casillas de verificación', hasOptions: true, answerable: true },
    RADIO: { label: 'Selección única', hasOptions: true, answerable: true },
    DATE: { label: 'Fecha', hasOptions: false, answerable: true },
    FILE: { label: 'Archivo', hasOptions: false, answerable: true },
    SECTION: { label: 'Sección', hasOptions: false, answerable: false },
    STATIC_TEXT: { label: 'Texto informativo', hasOptions: false, answerable: false },
};
