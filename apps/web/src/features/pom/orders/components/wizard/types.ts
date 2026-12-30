import type {
    CreateWasteRequest,
    WasteRequest,
    WasteRequestCatalogs,
    WasteRequestDocument,
    WasteRequestDraftCreated,
    WasteRequestPrecheckResult,
    WasteTypeCatalog,
} from '@repo/shared';

export type Catalogs = WasteRequestCatalogs;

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
    onPrecheck: () => Promise<WasteRequestPrecheckResult>;
    onCreateDraft: () => Promise<WasteRequestDraftCreated>;
    onUploadDraftDocument: (
        draftId: string,
        documentKind: string,
        file: File,
    ) => Promise<WasteRequestDocument>;
    onDeleteDraftDocument: (draftId: string, documentId: string) => Promise<void>;
    onSubmit: (
        dto: CreateWasteRequest,
        opts: { draftId?: string },
    ) => Promise<WasteRequest>;
    onCatalogByWasteType: (wasteTypeId: string) => Promise<WasteTypeCatalog>;
    generatorsPath: string | null;
};
