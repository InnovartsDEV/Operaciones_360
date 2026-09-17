import type {
    CreateWasteRequest,
    Parameter,
    WasteRequest,
    WasteRequestDocument,
    WasteRequestDraftCreated,
    WasteRequestPrecheckResult,
    WasteTypeCatalog,
} from '@repo/shared';
import { WASTE_REQUEST_CATALOG_CODES } from '@repo/shared';

export type Catalogs = Record<keyof typeof WASTE_REQUEST_CATALOG_CODES, Parameter[]>;

export type WizardStepId = 'requester' | 'documents' | 'wasteDetail' | 'authorizations';

export type WasteRequestFormItem = CreateWasteRequest['items'][number] & {
    treatment?: { id: string; name: string; active: boolean } | null;
};

export type WasteRequestWizardForm = Omit<CreateWasteRequest, 'items'> & {
    items: WasteRequestFormItem[];
};

export type StepProps = {
    form: WasteRequestWizardForm;
    setForm: (
        next: WasteRequestWizardForm | ((prev: WasteRequestWizardForm) => WasteRequestWizardForm),
    ) => void;
    catalogs: Catalogs;
};

export type WizardTransport = {
    onPrecheck: (documentNumber: string) => Promise<WasteRequestPrecheckResult>;
    onCreateDraft: (documentNumber: string) => Promise<WasteRequestDraftCreated>;
    onUploadDraftDocument: (
        draftId: string,
        documentKind: string,
        file: File,
        token: string,
    ) => Promise<WasteRequestDocument>;
    onSubmit: (
        dto: CreateWasteRequest,
        opts: { draftId?: string; token?: string },
    ) => Promise<WasteRequest>;
    onCatalogByWasteType: (
        wasteTypeId: string,
        documentNumber: string,
    ) => Promise<WasteTypeCatalog>;
};
