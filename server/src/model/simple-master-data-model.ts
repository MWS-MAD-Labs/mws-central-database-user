import type { ReportPillar, SubjectReligionCoverageMode } from "../generated/prisma/client";
import type { AuditValue } from "./audit-log-model";

export type SimpleMasterDataEntity = {
  id: string;
  name: string;
  parent_id?: string | null;
  // Only the subjects have one.
  pillar?: ReportPillar | null;
  is_religion_subject?: boolean;
  religion_coverage_mode?: SubjectReligionCoverageMode;
  religion_codes?: string[];
  // Only lists whose rows are referred to by a fixed key have one.
  key?: string | null;
  created_at: Date;
  updated_at: Date;
};

export const SIMPLE_MASTER_DATA_SORT_FIELDS = ["name", "created_at"] as const;
export type SimpleMasterDataSortField =
  (typeof SIMPLE_MASTER_DATA_SORT_FIELDS)[number];

export type CreateSimpleMasterDataRequest = {
  name: string;
  parent_id?: string | null;
  pillar?: ReportPillar | null;
  is_religion_subject?: boolean;
  religion_coverage_mode?: SubjectReligionCoverageMode;
  religion_codes?: string[];
};

export type UpdateSimpleMasterDataRequest = {
  id: string;
  name?: string;
  parent_id?: string | null;
  pillar?: ReportPillar | null;
  is_religion_subject?: boolean;
  religion_coverage_mode?: SubjectReligionCoverageMode;
  religion_codes?: string[];
};

export type GetSimpleMasterDataRequest = {
  id: string;
};

export type DeleteSimpleMasterDataRequest = {
  id: string;
};

export type SearchSimpleMasterDataRequest = {
  page: number;
  size: number;
  search?: string;
  sort_by?: SimpleMasterDataSortField;
  sort_order?: "asc" | "desc";
};

export type SimpleMasterDataResponse = {
  id: string;
  key?: string;
  name: string;
  parent_id?: string | null;
  pillar?: ReportPillar | null;
  is_religion_subject?: boolean;
  religion_coverage_mode?: SubjectReligionCoverageMode;
  religion_codes?: string[];
  created_at: string;
  updated_at: string;
};

export function toSimpleMasterDataResponse(
  entity: SimpleMasterDataEntity,
): SimpleMasterDataResponse {
  return {
    id: entity.id,
    ...(entity.key ? { key: entity.key } : {}),
    name: entity.name,
    ...(entity.parent_id !== undefined ? { parent_id: entity.parent_id } : {}),
    ...(entity.pillar !== undefined ? { pillar: entity.pillar } : {}),
    ...(entity.is_religion_subject !== undefined ? { is_religion_subject: entity.is_religion_subject } : {}),
    ...(entity.religion_coverage_mode !== undefined ? { religion_coverage_mode: entity.religion_coverage_mode } : {}),
    ...(entity.religion_codes !== undefined ? { religion_codes: entity.religion_codes } : {}),
    created_at: entity.created_at.toISOString(),
    updated_at: entity.updated_at.toISOString(),
  };
}

export function toSimpleMasterDataAuditSnapshot(
  entity: SimpleMasterDataEntity,
): AuditValue {
  return {
    name: entity.name,
    ...(entity.key ? { key: entity.key } : {}),
    ...(entity.parent_id !== undefined ? { parent_id: entity.parent_id } : {}),
    ...(entity.pillar !== undefined ? { pillar: entity.pillar } : {}),
    ...(entity.is_religion_subject !== undefined ? { is_religion_subject: entity.is_religion_subject } : {}),
    ...(entity.religion_coverage_mode !== undefined ? { religion_coverage_mode: entity.religion_coverage_mode } : {}),
    ...(entity.religion_codes !== undefined ? { religion_codes: entity.religion_codes } : {}),
  };
}
