export const COLLECTION_NOTIFICATION_PORT = Symbol(
  'COLLECTION_NOTIFICATION_PORT',
);

export interface CollectionRecordedDischarge {
  wasteTypeName: string | null;
  disposalCellName: string | null;
  quantity: number;
  unitName: string | null;
}

export interface CollectionRecordedNotification {
  organizationId: string;
  clientId: string;
  scheduledServiceId: string;
  serviceNumber: string | null;
  fixedRouteId: string | null;
  recordedAt: Date;
  manifestNumber: string | null;
  documentLabel?: string | null;
  wasteEnabled: boolean;
  discharges: CollectionRecordedDischarge[];
}

export interface CollectionNotificationPort {
  notifyCollectionRecorded(
    notification: CollectionRecordedNotification,
  ): Promise<void>;
}
