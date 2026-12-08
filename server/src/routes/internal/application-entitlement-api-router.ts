import { Hono } from "hono";
import { API_SCOPES } from "../../constants/api-scopes";
import { ApplicationEntitlementApiController } from "../../controller/internal/application-entitlement-api-controller";
import { requireScope } from "../../middleware/api-client-auth-middleware";
import type { ApiClientVariables } from "../../type/hono-context";

export const applicationEntitlementApiRouter = new Hono<{
  Variables: ApiClientVariables;
}>();

applicationEntitlementApiRouter.get(
  "/lookup",
  requireScope(API_SCOPES.APPLICATION_ENTITLEMENTS_READ),
  (c) => ApplicationEntitlementApiController.lookup(c),
);

applicationEntitlementApiRouter.post(
  "/lookup-batch",
  requireScope(API_SCOPES.APPLICATION_ENTITLEMENTS_READ),
  (c) => ApplicationEntitlementApiController.lookupBatch(c),
);

applicationEntitlementApiRouter.get(
  "/",
  requireScope(API_SCOPES.APPLICATION_ENTITLEMENTS_READ),
  (c) => ApplicationEntitlementApiController.list(c),
);

applicationEntitlementApiRouter.get(
  "/version",
  requireScope(API_SCOPES.APPLICATION_ENTITLEMENTS_READ),
  (c) => ApplicationEntitlementApiController.version(c),
);

applicationEntitlementApiRouter.get(
  "/unit-assignments",
  requireScope(API_SCOPES.APPLICATION_ENTITLEMENTS_READ),
  (c) => ApplicationEntitlementApiController.unitAssignments(c),
);

applicationEntitlementApiRouter.get(
  "/mentor-assignments",
  requireScope(API_SCOPES.APPLICATION_ENTITLEMENTS_READ),
  (c) => ApplicationEntitlementApiController.mentorAssignments(c),
);

applicationEntitlementApiRouter.get(
  "/applications",
  requireScope(API_SCOPES.APPLICATION_ENTITLEMENTS_READ),
  (c) => ApplicationEntitlementApiController.applications(c),
);

export const applicationPermissionApiRouter = new Hono<{ Variables: ApiClientVariables }>();

applicationPermissionApiRouter.put(
  "/:applicationId",
  requireScope(API_SCOPES.APPLICATION_PERMISSIONS_WRITE),
  (c) => ApplicationEntitlementApiController.syncPermissions(c),
);
applicationPermissionApiRouter.get(
  "/:applicationId/usage",
  requireScope(API_SCOPES.APPLICATION_ENTITLEMENTS_READ),
  (c) => ApplicationEntitlementApiController.permissionUsage(c),
);
applicationPermissionApiRouter.get(
  "/:applicationId",
  requireScope(API_SCOPES.APPLICATION_ENTITLEMENTS_READ),
  (c) => ApplicationEntitlementApiController.registeredPermissions(c),
);

export const applicationTaxonomyApiRouter = new Hono<{ Variables: ApiClientVariables }>();

applicationTaxonomyApiRouter.get(
  "/",
  requireScope(API_SCOPES.APPLICATION_ENTITLEMENTS_READ),
  (c) => ApplicationEntitlementApiController.taxonomy(c),
);

export const applicationCatalogApiRouter = new Hono<{ Variables: ApiClientVariables }>();

applicationCatalogApiRouter.get(
  "/",
  requireScope(API_SCOPES.APPLICATION_ENTITLEMENTS_READ),
  (c) => ApplicationEntitlementApiController.publishedApplications(c),
);

applicationCatalogApiRouter.get(
  "/:applicationId/logo",
  requireScope(API_SCOPES.APPLICATION_ENTITLEMENTS_READ),
  (c) => ApplicationEntitlementApiController.publishedLogo(c),
);
