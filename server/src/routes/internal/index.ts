import { Hono } from "hono";
import { apiClientAuthMiddleware } from "../../middleware/api-client-auth-middleware";
import {
  internalLimiterMiddleware,
  internalPreAuthLimiterMiddleware,
} from "../../middleware/rate-limiter";
import { employeeApiRouter } from "./employee-api-router";
import { studentApiRouter } from "./student-api-router";
import { internApiRouter } from "./intern-api-router";
import { personApiRouter } from "./person-api-router";
import { academicYearApiRouter } from "./academic-year-api-router";
import { classApiRouter } from "./class-api-router";
import { classTeacherAssignmentApiRouter } from "./class-teacher-assignment-api-router";
import { studentSupportAssignmentApiRouter } from "./student-support-assignment-api-router";
import type { ApiClientVariables } from "../../type/hono-context";
import { applicationCatalogApiRouter, applicationEntitlementApiRouter, applicationPermissionApiRouter, applicationTaxonomyApiRouter } from "./application-entitlement-api-router";
import { organizationUnitApiRouter } from "./organization-unit-api-router";
import { gradeSubjectApiRouter } from "./grade-subject-api-router";
import { learnspaceApiRouter } from "./learningspace-api-router";

export const internalRouter = new Hono<{ Variables: ApiClientVariables }>();

internalRouter.use("*", internalPreAuthLimiterMiddleware);
internalRouter.use("*", apiClientAuthMiddleware);
internalRouter.use("*", internalLimiterMiddleware);

internalRouter.route("/employees", employeeApiRouter);
internalRouter.route("/organization-units", organizationUnitApiRouter);
internalRouter.route("/students", studentApiRouter);
internalRouter.route("/interns", internApiRouter);
internalRouter.route("/persons", personApiRouter);
internalRouter.route("/classes", classApiRouter);
internalRouter.route("/academic-years", academicYearApiRouter);
internalRouter.route("/grade-subjects", gradeSubjectApiRouter);
internalRouter.route("/", learnspaceApiRouter);
internalRouter.route("/class-teacher-assignments", classTeacherAssignmentApiRouter);
internalRouter.route(
  "/student-support-assignments",
  studentSupportAssignmentApiRouter,
);
internalRouter.route(
  "/application-entitlements",
  applicationEntitlementApiRouter,
);
internalRouter.route("/application-permissions", applicationPermissionApiRouter);
internalRouter.route("/applications", applicationCatalogApiRouter);
internalRouter.route("/application-taxonomy", applicationTaxonomyApiRouter);
