import {
  AdminRole,
  AuditAction,
  AuditSource,
  type AdminUser,
  type Prisma,
  type PrismaClient,
  SubjectReligionCoverageMode,
} from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import { ResponseError } from "../error/response-error";
import type { AuditRequestContext } from "../model/audit-log-model";
import {
  toSimpleMasterDataAuditSnapshot,
  toSimpleMasterDataResponse,
  type CreateSimpleMasterDataRequest,
  type DeleteSimpleMasterDataRequest,
  type GetSimpleMasterDataRequest,
  type SearchSimpleMasterDataRequest,
  type SimpleMasterDataEntity,
  type SimpleMasterDataResponse,
  type SimpleMasterDataSortField,
  type UpdateSimpleMasterDataRequest,
} from "../model/simple-master-data-model";
import { paginate, type Pageable } from "../model/page-model";
import { AuditService } from "./audit-service";
import { SimpleMasterDataValidation } from "../validation/simple-master-data-validation";
import { Validation } from "../validation/validation";
import { getUniqueConstraintFields } from "../utils/prisma-error";

export type SimpleMasterDataDelegate = {
  findUnique: (args: {
    where: { id: string } | { name: string };
  }) => Promise<SimpleMasterDataEntity | null>;
  findFirst: (args: {
    where: Record<string, unknown>;
  }) => Promise<SimpleMasterDataEntity | null>;
  findMany: (args: {
    where: Record<string, unknown>;
    take: number;
    skip: number;
    orderBy: Record<string, unknown>;
  }) => Promise<SimpleMasterDataEntity[]>;
  count: (args: { where: Record<string, unknown> }) => Promise<number>;
  create: (args: { data: { name: string; key?: string; parent_id?: string | null; is_religion_subject?: boolean; religion_coverage_mode?: SubjectReligionCoverageMode; religion_codes?: string[] } }) => Promise<SimpleMasterDataEntity>;
  update: (args: {
    where: { id: string };
    data: { name?: string; parent_id?: string | null; is_religion_subject?: boolean; religion_coverage_mode?: SubjectReligionCoverageMode; religion_codes?: string[] };
  }) => Promise<SimpleMasterDataEntity>;
  delete: (args: { where: { id: string } }) => Promise<SimpleMasterDataEntity>;
};

export type ReferenceCheck = {
  label: string;
  count: (id: string) => Promise<number>;
};

export type SimpleMasterDataServiceConfig = {
  entityLabel: string;
  entityType: Prisma.ModelName;
  // Build delegates from the transaction so writes and audits stay atomic.
  delegate: (client: PrismaClient | Prisma.TransactionClient) => SimpleMasterDataDelegate;
  referenceChecks: ReferenceCheck[];
  // For lists that other data refers to by a key. The key is made from the name once and never changes.
  keyFrom?: (name: string) => string;
  // Runs in the transaction of a rename, for what keeps a copy of the name.
  afterRename?: (tx: Prisma.TransactionClient, entity: SimpleMasterDataEntity, previous: SimpleMasterDataEntity) => Promise<void>;
  hierarchical?: boolean;
  // The rows have a pillar of the philosophy of the school (subjects).
  pillared?: boolean;
  religionAware?: boolean;
};

export function createSimpleMasterDataService(
  config: SimpleMasterDataServiceConfig,
) {
  const { entityLabel, entityType, delegate, referenceChecks, keyFrom, afterRename, hierarchical = false, pillared = false, religionAware = false } = config;

  async function religionData(client: Prisma.TransactionClient, request: CreateSimpleMasterDataRequest | UpdateSimpleMasterDataRequest, existing?: SimpleMasterDataEntity) {
    if (!religionAware) return {};
    const enabled = request.is_religion_subject ?? existing?.is_religion_subject ?? false;
    const mode = request.religion_coverage_mode ?? existing?.religion_coverage_mode ?? SubjectReligionCoverageMode.ALL;
    const codes = request.religion_codes ?? existing?.religion_codes ?? [];
    if (!enabled) return { is_religion_subject: false, religion_coverage_mode: SubjectReligionCoverageMode.ALL, religion_codes: [] as string[] };
    if (mode === SubjectReligionCoverageMode.ALL && codes.length > 0) throw new ResponseError(400, "Selected religion codes are only allowed with Selected Religions coverage");
    if (mode === SubjectReligionCoverageMode.SELECTED && codes.length === 0) throw new ResponseError(400, "Select at least one religion");
    const activeCodes = await client.masterReligion.findMany({ where: { code: { in: codes }, is_active: true }, select: { code: true } });
    if (activeCodes.length !== codes.length) throw new ResponseError(400, "Every selected religion must be an active master religion");
    return { is_religion_subject: true, religion_coverage_mode: mode, religion_codes: codes };
  }

  async function requireParent(parentId: string | null | undefined, ownId?: string) {
    if (!hierarchical || parentId === undefined || parentId === null) return;
    if (parentId === ownId) throw new ResponseError(400, `A ${entityLabel} cannot be its own parent`);
    let currentId: string | null = parentId;
    const visited = new Set<string>();
    while (currentId) {
      if (currentId === ownId) throw new ResponseError(400, `A ${entityLabel} hierarchy cannot contain a cycle`);
      if (visited.has(currentId)) throw new ResponseError(400, `The existing ${entityLabel} hierarchy contains a cycle`);
      visited.add(currentId);
      const current = await delegate(prismaClient).findUnique({ where: { id: currentId } });
      if (!current) throw new ResponseError(400, `Parent ${capitalize(entityLabel)} does not exist`);
      currentId = current.parent_id ?? null;
    }
  }
  function rethrowAsFriendlyConflict(error: unknown): never {
    const fields = getUniqueConstraintFields(error);
    if (fields?.includes("name")) {
      throw new ResponseError(
        400,
        `A ${entityLabel} with this name already exists`,
      );
    }
    throw error;
  }

  return {
    async create(
      admin: AdminUser,
      request: CreateSimpleMasterDataRequest,
      context: AuditRequestContext = {},
    ): Promise<SimpleMasterDataResponse> {
      if (admin.role !== AdminRole.SUPER_ADMIN) {
        throw new ResponseError(
          403,
          `Forbidden: Only Super Admin can create a ${entityLabel}`,
        );
      }

      const createRequest = Validation.validate(
        SimpleMasterDataValidation.CREATE,
        request,
      );

      const existing = await delegate(prismaClient).findUnique({
        where: { name: createRequest.name },
      });
      if (existing) {
        throw new ResponseError(
          400,
          `A ${entityLabel} with this name already exists`,
        );
      }

      await requireParent(createRequest.parent_id);

      let key: string | undefined;
      if (keyFrom) {
        key = keyFrom(createRequest.name);
        if (!key) {
          throw new ResponseError(400, `Use letters or numbers in the ${entityLabel} name`);
        }
        const sameKey = await delegate(prismaClient).findFirst({ where: { key } });
        if (sameKey) {
          throw new ResponseError(
            400,
            `A ${entityLabel} with a very similar name already exists (${sameKey.name})`,
          );
        }
      }

      let entity;
      try {
        entity = await prismaClient.$transaction(async (tx) => {
          const newEntity = await delegate(tx).create({
            data: {
              name: createRequest.name,
              ...(key ? { key } : {}),
              ...(hierarchical ? { parent_id: createRequest.parent_id ?? null } : {}),
              ...(pillared ? { pillar: createRequest.pillar ?? null } : {}),
              ...(await religionData(tx, createRequest)),
            },
          });

          await AuditService.record(
            {
              action: AuditAction.CREATE_MASTER_DATA,
              source: AuditSource.UI,
              entity_type: entityType,
              entity_id: newEntity.id,
              admin_id: admin.id,
              new_values: toSimpleMasterDataAuditSnapshot(newEntity),
              ip_address: context.ip_address,
              user_agent: context.user_agent,
            },
            tx,
          );

          return newEntity;
        });
      } catch (error) {
        rethrowAsFriendlyConflict(error);
      }

      return toSimpleMasterDataResponse(entity);
    },

    async update(
      admin: AdminUser,
      request: UpdateSimpleMasterDataRequest,
      context: AuditRequestContext = {},
    ): Promise<SimpleMasterDataResponse> {
      if (admin.role !== AdminRole.SUPER_ADMIN) {
        throw new ResponseError(
          403,
          `Forbidden: Only Super Admin can update a ${entityLabel}`,
        );
      }

      const updateRequest = Validation.validate(
        SimpleMasterDataValidation.UPDATE,
        request,
      );

      const existing = await delegate(prismaClient).findUnique({
        where: { id: updateRequest.id },
      });
      if (!existing) {
        throw new ResponseError(404, `${capitalize(entityLabel)} not found`);
      }

      if (updateRequest.name && updateRequest.name !== existing.name) {
        const duplicate = await delegate(prismaClient).findUnique({
          where: { name: updateRequest.name },
        });
        if (duplicate) {
          throw new ResponseError(
            400,
            `A ${entityLabel} with this name already exists`,
          );
        }
      }


      await requireParent(updateRequest.parent_id, updateRequest.id);

      let entity;
      try {
        entity = await prismaClient.$transaction(async (tx) => {
          const updatedEntity = await delegate(tx).update({
            where: { id: updateRequest.id },
            data: {
              name: updateRequest.name,
              ...(hierarchical && updateRequest.parent_id !== undefined
                ? { parent_id: updateRequest.parent_id }
                : {}),
              ...(pillared && updateRequest.pillar !== undefined ? { pillar: updateRequest.pillar } : {}),
              ...(await religionData(tx, updateRequest, existing)),
            },
          });
          if (afterRename && updatedEntity.name !== existing.name) await afterRename(tx, updatedEntity, existing);

          await AuditService.record(
            {
              action: AuditAction.UPDATE_MASTER_DATA,
              source: AuditSource.UI,
              entity_type: entityType,
              entity_id: updatedEntity.id,
              admin_id: admin.id,
              old_values: toSimpleMasterDataAuditSnapshot(existing),
              new_values: toSimpleMasterDataAuditSnapshot(updatedEntity),
              ip_address: context.ip_address,
              user_agent: context.user_agent,
            },
            tx,
          );

          return updatedEntity;
        });
      } catch (error) {
        rethrowAsFriendlyConflict(error);
      }

      return toSimpleMasterDataResponse(entity);
    },

    async remove(
      admin: AdminUser,
      request: DeleteSimpleMasterDataRequest,
      context: AuditRequestContext = {},
    ): Promise<boolean> {
      if (admin.role !== AdminRole.SUPER_ADMIN) {
        throw new ResponseError(
          403,
          `Forbidden: Only Super Admin can delete a ${entityLabel}`,
        );
      }

      const deleteRequest = Validation.validate(
        SimpleMasterDataValidation.DELETE,
        request,
      );

      const existing = await delegate(prismaClient).findUnique({
        where: { id: deleteRequest.id },
      });
      if (!existing) {
        throw new ResponseError(404, `${capitalize(entityLabel)} not found`);
      }

      const counts = await Promise.all(
        referenceChecks.map((check) => check.count(deleteRequest.id)),
      );

      const usages = referenceChecks
        .map((check, i) => ({ count: counts[i]!, label: check.label }))
        .filter((usage) => usage.count > 0)
        .map((usage) => `${usage.count} ${usage.label}`);

      if (usages.length > 0) {
        throw new ResponseError(
          400,
          `Cannot delete: this ${entityLabel} is still referenced by ${usages.join(", ")}. Reassign or remove those first.`,
        );
      }

      await prismaClient.$transaction(async (tx) => {
        await delegate(tx).delete({ where: { id: deleteRequest.id } });

        await AuditService.record(
          {
            action: AuditAction.DELETE_MASTER_DATA,
            source: AuditSource.UI,
            entity_type: entityType,
            entity_id: existing.id,
            admin_id: admin.id,
            old_values: toSimpleMasterDataAuditSnapshot(existing),
            ip_address: context.ip_address,
            user_agent: context.user_agent,
          },
          tx,
        );
      });

      return true;
    },

    async get(
      admin: AdminUser,
      request: GetSimpleMasterDataRequest,
    ): Promise<SimpleMasterDataResponse> {
      void admin;

      const entity = await delegate(prismaClient).findUnique({
        where: { id: request.id },
      });
      if (!entity) {
        throw new ResponseError(404, `${capitalize(entityLabel)} not found`);
      }

      return toSimpleMasterDataResponse(entity);
    },

    async search(
      admin: AdminUser,
      request: SearchSimpleMasterDataRequest,
    ): Promise<Pageable<SimpleMasterDataResponse>> {
      void admin;

      const searchRequest = Validation.validate(
        SimpleMasterDataValidation.SEARCH,
        request,
      );

      const skip = (searchRequest.page - 1) * searchRequest.size;
      const where = {
        name: searchRequest.search
          ? { contains: searchRequest.search, mode: "insensitive" as const }
          : undefined,
      };

      return paginate(searchRequest.page, searchRequest.size, {
        count: () => delegate(prismaClient).count({ where }),
        findMany: () =>
          delegate(prismaClient)
            .findMany({
              where,
              take: searchRequest.size,
              skip,
              orderBy: buildOrderBy(
                searchRequest.sort_by || "name",
                searchRequest.sort_order || "asc",
              ),
            })
            .then((entities) => entities.map(toSimpleMasterDataResponse)),
      });
    },
  };
}

function buildOrderBy(
  sortBy: SimpleMasterDataSortField,
  sortOrder: "asc" | "desc",
) {
  return { [sortBy]: sortOrder };
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export type SimpleMasterDataService = ReturnType<
  typeof createSimpleMasterDataService
>;
