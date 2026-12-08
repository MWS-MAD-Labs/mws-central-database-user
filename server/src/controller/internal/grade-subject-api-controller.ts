import type { Context } from "hono";
import type { ApiClientVariables } from "../../type/hono-context";
import { GradeSubjectApiService } from "../../service/grade-subject-api-service";
import { ResponseError } from "../../error/response-error";

export class GradeSubjectApiController {
  static async list(c: Context<{ Variables: ApiClientVariables }>) {
    const page = c.req.query("page") ? Number(c.req.query("page")) : 1;
    const size = c.req.query("size") ? Number(c.req.query("size")) : 10;
    if (Number.isNaN(page)) throw new ResponseError(400, "page must be a valid number");
    if (Number.isNaN(size)) throw new ResponseError(400, "size must be a valid number");
    const response = await GradeSubjectApiService.list({ page, size });
    return c.json({ success: true, ...response });
  }
}
