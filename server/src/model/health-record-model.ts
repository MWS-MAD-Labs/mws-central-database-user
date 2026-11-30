import type { BloodType, HealthRecord } from "../generated/prisma/client";
import type { AuditValue } from "./audit-log-model";

export type CreateHealthRecordRequest = {
  student_id: string;
  blood_type?: BloodType;
  needs_assistance?: boolean;
  height_cm?: number | null;
  weight_kg?: number | null;
};

export type UpdateHealthRecordRequest = {
  student_id: string;
  blood_type?: BloodType;
  needs_assistance?: boolean;
  height_cm?: number | null;
  weight_kg?: number | null;
};

export type DeleteHealthRecordRequest = {
  student_id: string;
};

export type RestoreHealthRecordRequest = {
  student_id: string;
};

export type GetHealthRecordRequest = {
  student_id: string;
};

export type HealthRecordResponse = {
  id: string;
  student_id: string;
  blood_type: BloodType | null;
  needs_assistance: boolean;
  height_cm: number | null;
  weight_kg: number | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

export function toHealthRecordResponse(
  record: HealthRecord,
): HealthRecordResponse {
  return {
    id: record.id,
    student_id: record.student_id,
    blood_type: record.blood_type,
    needs_assistance: record.needs_assistance,
    height_cm: record.height_cm === null ? null : Number(record.height_cm),
    weight_kg: record.weight_kg === null ? null : Number(record.weight_kg),
    created_at: record.created_at.toISOString(),
    updated_at: record.updated_at.toISOString(),
    deleted_at: record.deleted_at ? record.deleted_at.toISOString() : null,
  };
}

export function toHealthRecordAuditSnapshot(
  record: HealthRecord,
  studentFullName?: string,
): AuditValue {
  return {
    student_id: record.student_id,
    // full_name is the audit entity label.
    full_name: studentFullName ?? null,
    blood_type: record.blood_type,
    needs_assistance: record.needs_assistance,
    height_cm: record.height_cm === null ? null : Number(record.height_cm),
    weight_kg: record.weight_kg === null ? null : Number(record.weight_kg),
    deleted_at: record.deleted_at ? record.deleted_at.toISOString() : null,
  };
}
