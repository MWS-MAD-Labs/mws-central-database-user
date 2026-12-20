import type { MasterReligion } from "../generated/prisma/client";

export type MasterReligionListRequest = { page: number; size: number; search?: string; sort_order?: "asc" | "desc" };
export type CreateMasterReligionRequest = { name: string; sort_order?: number };
export type UpdateMasterReligionRequest = { id: string; name?: string; is_active?: boolean; sort_order?: number };

export type MasterReligionResponse = {
  id: string;
  code: string;
  name: string;
  is_active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
};

export function toMasterReligionResponse(row: MasterReligion): MasterReligionResponse {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    is_active: row.is_active,
    sort_order: row.sort_order,
    created_at: row.created_at.toISOString(),
    updated_at: row.updated_at.toISOString(),
  };
}
