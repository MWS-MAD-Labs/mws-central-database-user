import { z } from "zod";
import { ReportPillar, SubjectReligionCoverageMode } from "../generated/prisma/client";
import { LIMITS } from "../constants/limits";
import { SIMPLE_MASTER_DATA_SORT_FIELDS } from "../model/simple-master-data-model";

export class SimpleMasterDataValidation {
  static readonly CREATE = z.object({
    name: z.string().min(1, "Name is required").max(LIMITS.MASTER_NAME_MAX, `Name can have up to ${LIMITS.MASTER_NAME_MAX} characters`),
    parent_id: z.string().min(1, "Parent Unit is required").nullable().optional(),
    pillar: z.enum(ReportPillar, { error: "Pillar is not one of the pillars" }).nullable().optional(),
    is_religion_subject: z.boolean().optional(),
    religion_coverage_mode: z.enum(SubjectReligionCoverageMode).optional(),
    religion_codes: z.array(z.string().trim().min(1).max(LIMITS.RELIGION_CODE_MAX)).max(LIMITS.RELIGION_CODES_MAX).refine((codes) => new Set(codes).size === codes.length, "Religion codes must be unique").optional(),
  }).strict();

  static readonly UPDATE = z.object({
    id: z.string().min(1, "ID is required"),
    name: z
      .string()
      .min(1, "Name is required")
      .max(LIMITS.MASTER_NAME_MAX, `Name can have up to ${LIMITS.MASTER_NAME_MAX} characters`)
      .optional(),
    parent_id: z.string().min(1, "Parent Unit is required").nullable().optional(),
    pillar: z.enum(ReportPillar, { error: "Pillar is not one of the pillars" }).nullable().optional(),
    is_religion_subject: z.boolean().optional(),
    religion_coverage_mode: z.enum(SubjectReligionCoverageMode).optional(),
    religion_codes: z.array(z.string().trim().min(1).max(LIMITS.RELIGION_CODE_MAX)).max(LIMITS.RELIGION_CODES_MAX).refine((codes) => new Set(codes).size === codes.length, "Religion codes must be unique").optional(),
  }).strict();

  static readonly DELETE = z.object({
    id: z.string().min(1, "ID is required"),
  }).strict();

  static readonly SEARCH = z.object({
    page: z.number().min(1).positive().default(1),
    size: z.number().min(1).positive().max(100).default(10),
    search: z.string().optional(),
    sort_by: z.enum(SIMPLE_MASTER_DATA_SORT_FIELDS).default("name").optional(),
    sort_order: z.enum(["asc", "desc"]).default("asc").optional(),
  }).strict();
}
