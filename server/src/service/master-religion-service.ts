import { AdminRole, AuditAction, AuditSource, Religion } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import { ResponseError } from "../error/response-error";
import { paginate, type Pageable } from "../model/page-model";
import { AuditService } from "./audit-service";
import { Validation } from "../validation/validation";
import { MasterReligionValidation } from "../validation/master-religion-validation";
import type { AuditRequestContext } from "../model/audit-log-model";
import type { AdminUser } from "../generated/prisma/client";
import type { CreateMasterReligionRequest, MasterReligionListRequest, MasterReligionResponse, UpdateMasterReligionRequest } from "../model/master-religion-model";
import { toMasterReligionResponse } from "../model/master-religion-model";
import { customReligionCode } from "../utils/religion-code";

export class MasterReligionService {
  static async list(request: MasterReligionListRequest): Promise<Pageable<MasterReligionResponse>> {
    const input = Validation.validate(MasterReligionValidation.LIST, request);
    const where = input.search ? { name: { contains: input.search, mode: "insensitive" as const } } : {};
    return paginate(input.page, input.size, {
      count: () => prismaClient.masterReligion.count({ where }),
      findMany: () => prismaClient.masterReligion.findMany({ where, take: input.size, skip: (input.page - 1) * input.size, orderBy: [{ sort_order: input.sort_order }, { name: "asc" }] }).then((rows) => rows.map(toMasterReligionResponse)),
    });
  }

  static async create(admin: AdminUser, request: CreateMasterReligionRequest, context: AuditRequestContext = {}): Promise<MasterReligionResponse> {
    if (admin.role !== AdminRole.SUPER_ADMIN) throw new ResponseError(403, "Forbidden: Only Super Admin can create a religion");
    const input = Validation.validate(MasterReligionValidation.CREATE, request);
    const code = customReligionCode(input.name);
    if (code === Religion.OTHER) throw new ResponseError(400, "Use a specific religion name");
    const row = await prismaClient.$transaction(async (tx) => {
      const created = await tx.masterReligion.create({ data: { code, name: input.name, sort_order: input.sort_order ?? 0 } });
      await AuditService.record({ action: AuditAction.CREATE_MASTER_DATA, source: AuditSource.UI, entity_type: "MasterReligion", entity_id: created.id, admin_id: admin.id, new_values: { code: created.code, name: created.name, is_active: created.is_active, sort_order: created.sort_order }, ip_address: context.ip_address, user_agent: context.user_agent }, tx);
      return created;
    }).catch((error) => { if (error instanceof Error && error.message.includes("Unique constraint")) throw new ResponseError(400, "A religion with this name or code already exists"); throw error; });
    return toMasterReligionResponse(row);
  }

  static async update(admin: AdminUser, request: UpdateMasterReligionRequest, context: AuditRequestContext = {}): Promise<MasterReligionResponse> {
    if (admin.role !== AdminRole.SUPER_ADMIN) throw new ResponseError(403, "Forbidden: Only Super Admin can update a religion");
    const input = Validation.validate(MasterReligionValidation.UPDATE, request);
    const existing = await prismaClient.masterReligion.findUnique({ where: { id: input.id } });
    if (!existing) throw new ResponseError(404, "Religion not found");
    if (existing.code === Religion.OTHER && input.is_active === false) throw new ResponseError(400, "The Other religion cannot be deactivated");
    const updated = await prismaClient.$transaction(async (tx) => {
      const row = await tx.masterReligion.update({ where: { id: input.id }, data: { name: input.name, is_active: input.is_active, sort_order: input.sort_order } });
      await AuditService.record({ action: AuditAction.UPDATE_MASTER_DATA, source: AuditSource.UI, entity_type: "MasterReligion", entity_id: row.id, admin_id: admin.id, old_values: { code: existing.code, name: existing.name, is_active: existing.is_active, sort_order: existing.sort_order }, new_values: { code: row.code, name: row.name, is_active: row.is_active, sort_order: row.sort_order }, ip_address: context.ip_address, user_agent: context.user_agent }, tx);
      return row;
    });
    return toMasterReligionResponse(updated);
  }
}
