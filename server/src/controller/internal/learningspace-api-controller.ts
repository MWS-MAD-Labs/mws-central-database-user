import type { Context } from "hono";
import type { ApiClientVariables } from "../../type/hono-context";
import { ResponseError } from "../../error/response-error";
import { InternalLearnspaceApiService } from "../../service/internal-learningspace-api-service";

function paging(c: Context<{ Variables: ApiClientVariables }>) {
  const page = c.req.query("page") ? Number(c.req.query("page")) : 1;
  const size = c.req.query("size") ? Number(c.req.query("size")) : 10;
  if (!Number.isInteger(page) || page < 1) throw new ResponseError(400, "page must be a valid positive integer");
  if (!Number.isInteger(size) || size < 1 || size > 100) throw new ResponseError(400, "size must be a valid integer from 1 to 100");
  return { page, size };
}

export class LearnspaceApiController {
  static async listPcRooms(c: Context<{ Variables: ApiClientVariables }>) {
    const { page, size } = paging(c);
    const result = await InternalLearnspaceApiService.listPcRooms(page, size);
    return c.json(result);
  }

  static async listPcAssignments(c: Context<{ Variables: ApiClientVariables }>) {
    const { page, size } = paging(c);
    const result = await InternalLearnspaceApiService.listPcAssignments(page, size);
    return c.json(result);
  }

  static async listIepCatalog(c: Context<{ Variables: ApiClientVariables }>) {
    const { page, size } = paging(c);
    const result = await InternalLearnspaceApiService.listIepCatalog(page, size);
    return c.json(result);
  }
}
