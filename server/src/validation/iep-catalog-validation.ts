import { z } from "zod";
import { IepCatalogKind } from "../generated/prisma/client";
import { LIMITS } from "../constants/limits";

const label = z.string().trim().min(1).max(LIMITS.IEP_CATALOG_LABEL_MAX);
const position = z.number().int().min(0).max(LIMITS.IEP_CATALOG_ITEMS_MAX * 10);

export const IepCatalogValidation = {
  LIST: z.object({
    page: z.number().int().min(1),
    size: z.number().int().min(1).max(100),
    kind: z.enum(IepCatalogKind).optional(),
    include_inactive: z.boolean().default(false),
  }).strict(),
  CREATE: z.object({ kind: z.enum(IepCatalogKind), label, position: position.optional() }).strict(),
  UPDATE: z.object({ id: z.string().min(1), label: label.optional(), position: position.optional(), is_active: z.boolean().optional() }).strict(),
};
