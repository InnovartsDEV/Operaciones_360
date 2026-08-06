import type { CreateWasteRequest, Parameter } from '@repo/shared';
import { WASTE_REQUEST_CATALOG_CODES } from '@repo/shared';

export type Catalogs = Record<keyof typeof WASTE_REQUEST_CATALOG_CODES, Parameter[]>;

export type StepProps = {
    form: CreateWasteRequest;
    setForm: (form: CreateWasteRequest) => void;
    catalogs: Catalogs;
};
