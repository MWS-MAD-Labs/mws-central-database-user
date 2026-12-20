import type { Context } from "hono";
import type { AdminVariables } from "../../type/hono-context";
import { ResponseError } from "../../error/response-error";
import { getAuditRequestContext } from "../../utils/audit-request-context";
import { IepCatalogService } from "../../service/iep-catalog-service";

export const IepCatalogController = {
  async list(c: Context<{ Variables: AdminVariables }>) {
    const page = Number(c.req.query("page") ?? 1);
    const size = Number(c.req.query("size") ?? 100);
    if (!Number.isInteger(page) || !Number.isInteger(size)) throw new ResponseError(400, "page and size must be valid numbers");
    return c.json(await IepCatalogService.list({ page, size, kind: c.req.query("kind") as never, include_inactive: c.req.query("include_inactive") === "true" }));
  },
  async create(c: Context<{ Variables: AdminVariables }>) {
    return c.json({ data: await IepCatalogService.create(c.var.admin, await c.req.json(), getAuditRequestContext(c)) });
  },
  async update(c: Context<{ Variables: AdminVariables }>) {
    const id = c.req.param("id");
    if (!id) throw new ResponseError(400, "ID is required in parameter");
    return c.json({ data: await IepCatalogService.update(c.var.admin, { ...(await c.req.json()), id }, getAuditRequestContext(c)) });
  },
};
