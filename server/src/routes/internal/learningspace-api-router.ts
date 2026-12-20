import { Hono } from "hono";
import { LearnspaceApiController } from "../../controller/internal/learningspace-api-controller";
import { API_SCOPES } from "../../constants/api-scopes";
import { requireScope } from "../../middleware/api-client-auth-middleware";
import type { ApiClientVariables } from "../../type/hono-context";

export const learnspaceApiRouter = new Hono<{ Variables: ApiClientVariables }>();

learnspaceApiRouter.get(
  "/pc-activity-rooms",
  requireScope(API_SCOPES.PC_ACTIVITY_ROOMS_READ),
  (c) => LearnspaceApiController.listPcRooms(c),
);
learnspaceApiRouter.get(
  "/pc-assignments",
  requireScope(API_SCOPES.PC_ASSIGNMENTS_READ),
  (c) => LearnspaceApiController.listPcAssignments(c),
);
learnspaceApiRouter.get(
  "/iep-catalog",
  requireScope(API_SCOPES.IEP_CATALOG_READ),
  (c) => LearnspaceApiController.listIepCatalog(c),
);
