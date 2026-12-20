import { AdminRole, AuditAction, AuditSource, IepCatalogKind, type AdminUser } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import { ResponseError } from "../error/response-error";
import { paginate, type Pageable } from "../model/page-model";
import { Validation } from "../validation/validation";
import { IepCatalogValidation } from "../validation/iep-catalog-validation";
import type { AuditRequestContext } from "../model/audit-log-model";
import { AuditService } from "./audit-service";
import { toIepCatalogItemResponse, type CreateIepCatalogItemRequest, type IepCatalogItemResponse, type IepCatalogListRequest, type UpdateIepCatalogItemRequest } from "../model/iep-catalog-model";

const keyOf = (label: string) => label.trim().toLocaleLowerCase();

function assertSuperAdmin(admin: AdminUser, action: string) {
  if (admin.role !== AdminRole.SUPER_ADMIN) throw new ResponseError(403, `Forbidden: Only Super Admin can ${action} IEP catalog items`);
}

export class IepCatalogService {
  static async list(request: IepCatalogListRequest, activeOnly = false, excludeSubject = false): Promise<Pageable<IepCatalogItemResponse>> {
    const input = Validation.validate(IepCatalogValidation.LIST, request);
    const where = {
      ...(input.kind ? { kind: input.kind } : {}),
      ...(excludeSubject ? { kind: { not: IepCatalogKind.SUBJECT } } : {}),
      ...(activeOnly || !input.include_inactive ? { is_active: true } : {}),
    };
    return paginate(input.page, input.size, {
      count: () => prismaClient.iepCatalogItem.count({ where }),
      findMany: () => prismaClient.iepCatalogItem.findMany({ where, take: input.size, skip: (input.page - 1) * input.size, orderBy: [{ kind: "asc" }, { position: "asc" }, { id: "asc" }] }).then((rows) => rows.map(toIepCatalogItemResponse)),
    });
  }

  static async create(admin: AdminUser, request: CreateIepCatalogItemRequest, context: AuditRequestContext = {}): Promise<IepCatalogItemResponse> {
    assertSuperAdmin(admin, "create");
    const input = Validation.validate(IepCatalogValidation.CREATE, request);
    try {
      const row = await prismaClient.$transaction(async (tx) => {
        const created = await tx.iepCatalogItem.create({ data: { ...input, label: input.label.trim(), label_key: keyOf(input.label) } });
        await AuditService.record({ action: AuditAction.CREATE_MASTER_DATA, source: AuditSource.UI, entity_type: "IepCatalogItem", entity_id: created.id, admin_id: admin.id, new_values: { kind: created.kind, label: created.label, position: created.position, is_active: created.is_active }, ip_address: context.ip_address, user_agent: context.user_agent }, tx);
        return created;
      });
      return toIepCatalogItemResponse(row);
    } catch (error) {
      if (error instanceof Error && error.message.includes("Unique constraint")) throw new ResponseError(400, "An IEP catalog item with this label already exists in the category");
      throw error;
    }
  }

  static async update(admin: AdminUser, request: UpdateIepCatalogItemRequest, context: AuditRequestContext = {}): Promise<IepCatalogItemResponse> {
    assertSuperAdmin(admin, "update");
    const input = Validation.validate(IepCatalogValidation.UPDATE, request);
    const existing = await prismaClient.iepCatalogItem.findUnique({ where: { id: input.id } });
    if (!existing) throw new ResponseError(404, "IEP catalog item not found");
    try {
      const row = await prismaClient.$transaction(async (tx) => {
        const updated = await tx.iepCatalogItem.update({ where: { id: input.id }, data: { ...(input.label === undefined ? {} : { label: input.label.trim(), label_key: keyOf(input.label) }), ...(input.position === undefined ? {} : { position: input.position }), ...(input.is_active === undefined ? {} : { is_active: input.is_active }) } });
        await AuditService.record({ action: AuditAction.UPDATE_MASTER_DATA, source: AuditSource.UI, entity_type: "IepCatalogItem", entity_id: updated.id, admin_id: admin.id, old_values: { kind: existing.kind, label: existing.label, position: existing.position, is_active: existing.is_active }, new_values: { kind: updated.kind, label: updated.label, position: updated.position, is_active: updated.is_active }, ip_address: context.ip_address, user_agent: context.user_agent }, tx);
        return updated;
      });
      return toIepCatalogItemResponse(row);
    } catch (error) {
      if (error instanceof Error && error.message.includes("Unique constraint")) throw new ResponseError(400, "An IEP catalog item with this label already exists in the category");
      throw error;
    }
  }
}
