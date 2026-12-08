import { Hono } from "hono";
import { GradeSubjectApiController } from "../../controller/internal/grade-subject-api-controller";
import { requireScope } from "../../middleware/api-client-auth-middleware";
import type { ApiClientVariables } from "../../type/hono-context";
import { API_SCOPES } from "../../constants/api-scopes";

export const gradeSubjectApiRouter = new Hono<{ Variables: ApiClientVariables }>();

gradeSubjectApiRouter.get("/", requireScope(API_SCOPES.CLASSES_READ), (c) => GradeSubjectApiController.list(c));
