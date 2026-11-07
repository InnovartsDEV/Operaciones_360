export type Generator = {
    id: string;
    name: string;
    documentTypeId: string;
    documentTypeName: string | null;
    documentNumber: string;
    active: boolean;
    isClient: boolean;
};

export type GeneratorRef = {
    id: string;
    name: string;
    documentTypeId: string;
    documentTypeName: string | null;
    documentNumber: string;
};
