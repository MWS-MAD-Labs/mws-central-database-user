import type { Context } from "hono";
import type { AdminVariables } from "../../type/hono-context";
import { ResponseError } from "../../error/response-error";
import { getAuditRequestContext } from "../../utils/audit-request-context";
import { MasterReligionService } from "../../service/master-religion-service";

export const MasterReligionController = {
  async list(c: Context<{ Variables: AdminVariables }>) {
    const page = Number(c.req.query("page") ?? 1);
    const size = Number(c.req.query("size") ?? 100);
    if (Number.isNaN(page) || Number.isNaN(size)) throw new ResponseError(400, "page and size must be valid numbers");
    return c.json(await MasterReligionService.list({ page, size, search: c.req.query("search"), sort_order: (c.req.query("sort_order") as "asc" | "desc" | undefined) ?? "asc" }));
  },
  async create(c: Context<{ Variables: AdminVariables }>) {
    return c.json({ data: await MasterReligionService.create(c.var.admin, await c.req.json(), getAuditRequestContext(c)) });
  },
  async update(c: Context<{ Variables: AdminVariables }>) {
    const id = c.req.param("id");
    if (!id) throw new ResponseError(400, "ID is required in parameter");
    return c.json({ data: await MasterReligionService.update(c.var.admin, { ...(await c.req.json()), id }, getAuditRequestContext(c)) });
  },
};
