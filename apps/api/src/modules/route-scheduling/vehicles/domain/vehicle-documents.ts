import type {
  VehicleDocumentStatus,
  VehicleDocumentType,
  VehicleDocumentUploader,
  VehicleDocumentView,
} from '@repo/shared';
import {
  VEHICLE_DOCUMENT_ALERT_DAYS,
  VEHICLE_DOCUMENT_LABELS,
  VEHICLE_DOCUMENT_TYPE_VALUES,
  isVehicleDocumentType,
} from '@repo/shared';
import { getBogotaDateParts } from '../../../../common/date/bogota-date';

const DAY_MS = 24 * 60 * 60 * 1000;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export interface StoredVehicleDocument {
  storagePath: string;
  fileName: string;
  mimeType: string;
  expiresAt: string;
  uploadedAt: string;
  uploadedBy: VehicleDocumentUploader;
  uploadedByUserId: string | null;
}

export type StoredVehicleDocuments = Partial<
  Record<VehicleDocumentType, StoredVehicleDocument>
>;

export function bogotaCalendarDate(now: Date): Date {
  const { year, month, day } = getBogotaDateParts(now);
  return new Date(Date.UTC(year, month - 1, day));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseStoredDocument(raw: unknown): StoredVehicleDocument | null {
  if (!isRecord(raw)) return null;
  const {
    storagePath,
    fileName,
    mimeType,
    expiresAt,
    uploadedAt,
    uploadedBy,
    uploadedByUserId,
  } = raw;
  if (
    typeof storagePath !== 'string' ||
    typeof expiresAt !== 'string' ||
    !ISO_DATE.test(expiresAt)
  ) {
    return null;
  }
  return {
    storagePath,
    fileName: typeof fileName === 'string' ? fileName : storagePath,
    mimeType:
      typeof mimeType === 'string' ? mimeType : 'application/octet-stream',
    expiresAt,
    uploadedAt: typeof uploadedAt === 'string' ? uploadedAt : '',
    uploadedBy: uploadedBy === 'DRIVER' ? 'DRIVER' : 'STAFF',
    uploadedByUserId:
      typeof uploadedByUserId === 'string' ? uploadedByUserId : null,
  };
}

export function parseStoredVehicleDocuments(
  raw: unknown,
): StoredVehicleDocuments {
  if (!isRecord(raw)) return {};
  const documents: StoredVehicleDocuments = {};
  for (const [key, value] of Object.entries(raw)) {
    if (!isVehicleDocumentType(key)) continue;
    const parsed = parseStoredDocument(value);
    if (parsed) documents[key] = parsed;
  }
  return documents;
}

export function daysUntil(expiresAt: string, today: Date): number {
  const year = Number(expiresAt.slice(0, 4));
  const month = Number(expiresAt.slice(5, 7));
  const day = Number(expiresAt.slice(8, 10));
  return Math.round(
    (Date.UTC(year, month - 1, day) - today.getTime()) / DAY_MS,
  );
}

export function computeVehicleDocumentStatus(
  expiresAt: string | null,
  hasFile: boolean,
  today: Date,
): { status: VehicleDocumentStatus; daysRemaining: number | null } {
  if (!hasFile || !expiresAt || !ISO_DATE.test(expiresAt)) {
    return { status: 'SIN_DOCUMENTO', daysRemaining: null };
  }
  const daysRemaining = daysUntil(expiresAt, today);
  if (daysRemaining < 0) return { status: 'VENCIDO', daysRemaining };
  if (daysRemaining <= VEHICLE_DOCUMENT_ALERT_DAYS) {
    return { status: 'POR_VENCER', daysRemaining };
  }
  return { status: 'VIGENTE', daysRemaining };
}

export function toVehicleDocumentViews(
  documents: StoredVehicleDocuments,
  today: Date,
): VehicleDocumentView[] {
  return VEHICLE_DOCUMENT_TYPE_VALUES.map((type) => {
    const stored = documents[type];
    const { status, daysRemaining } = computeVehicleDocumentStatus(
      stored?.expiresAt ?? null,
      !!stored,
      today,
    );
    return {
      type,
      label: VEHICLE_DOCUMENT_LABELS[type],
      status,
      hasFile: !!stored,
      fileName: stored?.fileName ?? null,
      mimeType: stored?.mimeType ?? null,
      expiresAt: stored?.expiresAt ?? null,
      daysRemaining,
      uploadedAt: stored?.uploadedAt || null,
      uploadedBy: stored?.uploadedBy ?? null,
    };
  });
}
