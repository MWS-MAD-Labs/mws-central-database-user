import { z } from "zod";
import { LIMITS } from "../constants/limits";

const name = z.string().trim().min(1).max(LIMITS.RELIGION_NAME_MAX);
const sortOrder = z.number().int().min(0).max(LIMITS.RELIGION_SORT_ORDER_MAX);

export const MasterReligionValidation = {
  CREATE: z.object({ name, sort_order: sortOrder.optional() }).strict(),
  UPDATE: z.object({ id: z.string().min(1), name: name.optional(), is_active: z.boolean().optional(), sort_order: sortOrder.optional() }).strict(),
  LIST: z.object({ page: z.number().int().min(1), size: z.number().int().min(1).max(100), search: z.string().trim().max(LIMITS.RELIGION_NAME_MAX).optional(), sort_order: z.enum(["asc", "desc"]).default("asc") }).strict(),
};
