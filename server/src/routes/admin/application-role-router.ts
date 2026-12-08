import { Hono } from "hono";
import {
  ApplicationAccessController,
  ApplicationAccessRuleController,
  ApplicationOrganizationController,
  ApplicationPermissionController,
  ApplicationRoleController,
} from "../../controller/admin/application-entitlement-controller";
import type { AdminVariables } from "../../type/hono-context";

export const applicationRoleRouter = new Hono<{ Variables: AdminVariables }>();

applicationRoleRouter.get("/", (c) => ApplicationRoleController.list(c));
applicationRoleRouter.post("/", (c) => ApplicationRoleController.create(c));
applicationRoleRouter.patch("/order", (c) => ApplicationRoleController.reorder(c));
applicationRoleRouter.patch("/:id/key", (c) => ApplicationRoleController.changeKey(c));
applicationRoleRouter.patch("/:id", (c) => ApplicationRoleController.update(c));
applicationRoleRouter.delete("/:id", (c) => ApplicationRoleController.remove(c));

export const applicationAccessRuleRouter = new Hono<{ Variables: AdminVariables }>();

applicationAccessRuleRouter.get("/:id", (c) => ApplicationAccessRuleController.get(c));
applicationAccessRuleRouter.post("/", (c) => ApplicationAccessRuleController.create(c));
applicationAccessRuleRouter.patch("/:id", (c) => ApplicationAccessRuleController.update(c));
applicationAccessRuleRouter.delete("/:id", (c) => ApplicationAccessRuleController.remove(c));

export const applicationAccessRouter = new Hono<{ Variables: AdminVariables }>();

applicationAccessRouter.get("/applications", (c) => ApplicationAccessController.applications(c));
applicationAccessRouter.post("/applications", (c) => ApplicationAccessController.createApplication(c));
applicationAccessRouter.get("/context", (c) => ApplicationAccessController.context(c));
applicationAccessRouter.get("/apps/:applicationId/exceptions", (c) => ApplicationAccessController.exceptions(c));
applicationAccessRouter.get("/apps/:applicationId/unit-assignments", (c) => ApplicationAccessController.unitAssignments(c));
applicationAccessRouter.put("/apps/:applicationId/unit-assignments", (c) => ApplicationAccessController.replaceUnitAssignments(c));
applicationAccessRouter.get("/apps/:applicationId/mentor-assignments", (c) => ApplicationAccessController.mentorAssignments(c));
applicationAccessRouter.get("/apps/:applicationId/mentor-assignments/history", (c) => ApplicationAccessController.mentorAssignmentHistory(c));
applicationAccessRouter.post("/apps/:applicationId/mentor-assignments", (c) => ApplicationAccessController.assignMentor(c));
applicationAccessRouter.put("/apps/:applicationId/mentors/:mentorPersonId/mentees", (c) => ApplicationAccessController.setMentorMentees(c));
applicationAccessRouter.post("/apps/:applicationId/mentor-assignments/:assignmentId/end", (c) => ApplicationAccessController.endMentorAssignment(c));
applicationAccessRouter.get("/hub-address-check", (c) => ApplicationAccessController.hubAddressCheck(c));
applicationAccessRouter.get("/application-address-check", (c) => ApplicationAccessController.applicationAddressCheck(c));
applicationAccessRouter.post("/hub-signing-key", (c) => ApplicationAccessController.hubSigningKey(c));
applicationAccessRouter.post("/hub-secret-check", (c) => ApplicationAccessController.hubSecretCheck(c));
applicationAccessRouter.get("/secrets-status", (c) => ApplicationAccessController.secretsStatus(c));
applicationAccessRouter.get("/taxonomy", (c) => ApplicationAccessController.taxonomy(c));
applicationAccessRouter.get("/scope-catalog", (c) => ApplicationAccessController.scopeCatalog(c));
applicationAccessRouter.get("/apps/:applicationId/role-options", (c) => ApplicationAccessController.roleOptions(c));
applicationAccessRouter.get("/apps/:applicationId/settings", (c) => ApplicationAccessController.settings(c));
applicationAccessRouter.get("/apps/:applicationId/details", (c) => ApplicationAccessController.getApplication(c));
applicationAccessRouter.patch("/apps/:applicationId/details", (c) => ApplicationAccessController.updateApplication(c));
applicationAccessRouter.patch("/apps/:applicationId/connection-scopes", (c) => ApplicationAccessController.updateConnectionScopes(c));
applicationAccessRouter.post("/apps/:applicationId/rotate", (c) => ApplicationAccessController.rotateConnection(c));
applicationAccessRouter.patch("/apps/:applicationId/hub-address", (c) => ApplicationAccessController.updateHubAddress(c));
applicationAccessRouter.post("/apps/:applicationId/check", (c) => ApplicationAccessController.checkAddress(c));
applicationAccessRouter.post("/apps/:applicationId/hub-secret", (c) => ApplicationAccessController.setHubSecret(c));
applicationAccessRouter.post("/apps/:applicationId/hub-app-secret", (c) => ApplicationAccessController.setHubAppSecret(c));
applicationAccessRouter.get("/apps/:applicationId/hub-secret-impact", (c) => ApplicationAccessController.hubSecretImpact(c));
applicationAccessRouter.patch("/apps/:applicationId/env-settings", (c) => ApplicationAccessController.updateEnvSettings(c));
applicationAccessRouter.post("/apps/:applicationId/retire", (c) => ApplicationAccessController.retire(c));
applicationAccessRouter.post("/apps/:applicationId/restore", (c) => ApplicationAccessController.restore(c));
applicationAccessRouter.get("/apps/:applicationId/removal", (c) => ApplicationAccessController.removal(c));
applicationAccessRouter.delete("/apps/:applicationId", (c) => ApplicationAccessController.removeApplication(c));
applicationAccessRouter.get("/apps/:applicationId/setup", (c) => ApplicationAccessController.setup(c));
applicationAccessRouter.post("/apps/:applicationId/connect", (c) => ApplicationAccessController.connect(c));
applicationAccessRouter.post("/apps/:applicationId/publish", (c) => ApplicationAccessController.publish(c));
applicationAccessRouter.post("/apps/:applicationId/unpublish", (c) => ApplicationAccessController.unpublish(c));
applicationAccessRouter.get("/apps/:applicationId", (c) => ApplicationAccessController.application(c));
applicationAccessRouter.get("/candidates", (c) => ApplicationAccessController.candidates(c));
applicationAccessRouter.get("/", (c) => ApplicationAccessController.list(c));

export const applicationOrganizationRouter = new Hono<{ Variables: AdminVariables }>();

applicationOrganizationRouter.get("/", (c) => ApplicationOrganizationController.list(c));

export const applicationPermissionRouter = new Hono<{ Variables: AdminVariables }>();

applicationPermissionRouter.get("/", (c) => ApplicationPermissionController.list(c));
applicationPermissionRouter.post("/", (c) => ApplicationPermissionController.create(c));
