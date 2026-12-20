import { Hono } from "hono";
import { EmailChangeController } from "../../controller/admin/email-change-controller";
import { StudentController } from "../../controller/admin/student-controller";
import { EnrollmentController } from "../../controller/admin/enrollment-controller";
import { ParentGuardianController } from "../../controller/admin/parent-guardian-controller";
import { ConsentController } from "../../controller/admin/consent-controller";
import { HealthRecordController } from "../../controller/admin/health-record-controller";
import { HealthMeasurementController } from "../../controller/admin/health-measurement-controller";
import { SpecialNeedsProfileController } from "../../controller/admin/special-needs-profile-controller";
import { HealthNoteController } from "../../controller/admin/health-note-controller";
import { VaccineRecordController } from "../../controller/admin/vaccine-record-controller";
import { ConsentAttachmentController } from "../../controller/admin/consent-attachment-controller";
import { PCActivityController } from "../../controller/admin/pc-activity-controller";
import { StudentSupportAssignmentController } from "../../controller/admin/student-support-assignment-controller";
import { ExportController } from "../../controller/admin/export-controller";
import { ImportController } from "../../controller/admin/import-controller";
import { StudentPhotoController } from "../../controller/admin/student-photo-controller";
import { StudentMutationHistoryController } from "../../controller/admin/student-mutation-history-controller";
import { GoogleAccountController } from "../../controller/admin/google-account-controller";
import {
  attachmentUploadBodyLimit,
  bulkPhotoUploadBodyLimit,
  photoUploadBodyLimit,
} from "../../middleware/upload-body-limit";
import type { AdminVariables } from "../../type/hono-context";

export const studentRouter = new Hono<{ Variables: AdminVariables }>();

studentRouter.get("/", (c) => StudentController.search(c));
studentRouter.post("/", (c) => StudentController.create(c));
// Must come before /:id - otherwise Hono matches "export"/"import" as the :id param.
studentRouter.get("/export", (c) => ExportController.exportStudents(c));
studentRouter.post("/:id/sensitive-fields/access", (c) =>
  StudentController.revealPii(c),
);
studentRouter.get("/count-total", (c) => StudentController.countTotal(c));
// The student's Google account. Details go to a parent or guardian Central holds, never to a typed address.
studentRouter.get("/:id/google", GoogleAccountController.status("student"));
studentRouter.post("/:id/google/provision", GoogleAccountController.provision("student"));
studentRouter.post("/:id/google/reset-password", GoogleAccountController.resetPassword("student"));
studentRouter.post("/:id/google/send-sign-in", GoogleAccountController.sendSignIn("student"));
studentRouter.post("/:id/google/restore", GoogleAccountController.restore("student"));
studentRouter.post("/:id/google/unlink", GoogleAccountController.unlink("student"));
studentRouter.post("/:id/google/suspend", GoogleAccountController.suspend("student", true));
studentRouter.post("/:id/google/unsuspend", GoogleAccountController.suspend("student", false));
studentRouter.get("/version", (c) => StudentController.getVersion(c));
studentRouter.get("/backfill-candidates", (c) =>
  StudentController.getBackfillCandidates(c),
);
studentRouter.post("/import/preview", (c) => ImportController.previewStudents(c));
studentRouter.post("/import/:jobId/commit", (c) =>
  ImportController.commitStudents(c),
);
// Must come before /import/:jobId - otherwise Hono matches "fields" as jobId.
studentRouter.get("/import/fields", (c) =>
  ImportController.getStudentFields(c),
);
studentRouter.get("/import/:jobId", (c) => ImportController.getJob(c));
studentRouter.post("/import/:jobId/rollback", (c) =>
  ImportController.rollbackStudents(c),
);
studentRouter.delete("/import/cleanup", (c) => ImportController.cleanup(c));
studentRouter.patch("/bulk/delete", (c) => StudentController.bulkRemove(c));
studentRouter.patch("/bulk/restore", (c) => StudentController.bulkRestore(c));
studentRouter.patch("/bulk/deactivate", (c) =>
  StudentController.bulkDeactivate(c),
);
studentRouter.patch("/bulk/reactivate", (c) =>
  StudentController.bulkReactivate(c),
);
// Must come before /:id - otherwise Hono matches "photos" as the :id param.
studentRouter.post("/photos/bulk-preview", bulkPhotoUploadBodyLimit, (c) =>
  StudentPhotoController.bulkPreview(c),
);
studentRouter.post("/photos/bulk-commit", bulkPhotoUploadBodyLimit, (c) =>
  StudentPhotoController.bulkCommit(c),
);
studentRouter.patch("/:id", (c) => StudentController.update(c));
studentRouter.post("/:id/change-email", EmailChangeController.change("student"));
studentRouter.get("/:id", (c) => StudentController.get(c));
studentRouter.patch("/delete/:id", (c) => StudentController.remove(c));
studentRouter.patch("/restore/:id", (c) => StudentController.restore(c));
studentRouter.patch("/:id/reissue-nis", (c) => StudentController.reissueNis(c));
studentRouter.patch("/:id/deactivate", (c) => StudentController.deactivate(c));
studentRouter.patch("/:id/reactivate", (c) => StudentController.reactivate(c));
studentRouter.post("/:id/photo", photoUploadBodyLimit, (c) =>
  StudentPhotoController.upload(c),
);
studentRouter.get("/:id/mutation-history", (c) =>
  StudentMutationHistoryController.getHistory(c),
);
studentRouter.patch("/:id/mutation-history/:historyId/rollback", (c) =>
  StudentMutationHistoryController.rollback(c),
);
studentRouter.delete("/:id/photo", (c) => StudentPhotoController.remove(c));

studentRouter.post("/:id/enrollments", (c) => EnrollmentController.create(c));
studentRouter.get("/:id/enrollments", (c) =>
  EnrollmentController.getHistory(c),
);
studentRouter.patch("/:id/enrollments/:enrollmentId/promote", (c) =>
  EnrollmentController.promote(c),
);
studentRouter.patch("/:id/enrollments/:enrollmentId/transfer", (c) =>
  EnrollmentController.transfer(c),
);
studentRouter.patch("/:id/enrollments/:enrollmentId/fix-class", (c) =>
  EnrollmentController.fixClass(c),
);
studentRouter.patch("/:id/enrollments/:enrollmentId/start-date", (c) =>
  EnrollmentController.updateStartDate(c),
);
studentRouter.patch("/:id/enrollments/:enrollmentId/close", (c) =>
  EnrollmentController.close(c),
);
studentRouter.patch("/:id/enrollments/:enrollmentId/reactivate", (c) =>
  EnrollmentController.reactivate(c),
);
studentRouter.patch("/:id/enrollments/delete/:enrollmentId", (c) =>
  EnrollmentController.remove(c),
);
studentRouter.patch("/:id/enrollments/restore/:enrollmentId", (c) =>
  EnrollmentController.restore(c),
);

studentRouter.post("/:id/parents", (c) => ParentGuardianController.create(c));
studentRouter.get("/:id/parents", (c) => ParentGuardianController.getList(c));
studentRouter.patch("/:id/parents/:parentId", (c) =>
  ParentGuardianController.update(c),
);
studentRouter.patch("/:id/parents/delete/:parentId", (c) =>
  ParentGuardianController.remove(c),
);
studentRouter.patch("/:id/parents/restore/:parentId", (c) =>
  ParentGuardianController.restore(c),
);

studentRouter.post("/:id/consents", (c) => ConsentController.create(c));
studentRouter.get("/:id/consents", (c) => ConsentController.getList(c));
studentRouter.patch("/:id/consents/:consentId", (c) =>
  ConsentController.update(c),
);
studentRouter.patch("/:id/consents/delete/:consentId", (c) =>
  ConsentController.remove(c),
);
studentRouter.patch("/:id/consents/restore/:consentId", (c) =>
  ConsentController.restore(c),
);

studentRouter.post("/:id/consents/:consentId/attachments", attachmentUploadBodyLimit, (c) =>
  ConsentAttachmentController.upload(c),
);
studentRouter.get("/:id/consents/:consentId/attachments", (c) =>
  ConsentAttachmentController.getList(c),
);
studentRouter.get(
  "/:id/consents/:consentId/attachments/:attachmentId/download",
  (c) => ConsentAttachmentController.download(c),
);
studentRouter.patch(
  "/:id/consents/:consentId/attachments/delete/:attachmentId",
  (c) => ConsentAttachmentController.remove(c),
);
studentRouter.patch(
  "/:id/consents/:consentId/attachments/restore/:attachmentId",
  (c) => ConsentAttachmentController.restore(c),
);

studentRouter.post("/:id/health-record", (c) =>
  HealthRecordController.create(c),
);
studentRouter.get("/:id/health-record", (c) => HealthRecordController.get(c));
studentRouter.patch("/:id/health-record", (c) =>
  HealthRecordController.update(c),
);
studentRouter.patch("/:id/health-record/delete", (c) =>
  HealthRecordController.remove(c),
);
studentRouter.patch("/:id/health-record/restore", (c) =>
  HealthRecordController.restore(c),
);
studentRouter.get("/:id/health-measurements", (c) => HealthMeasurementController.list(c));
studentRouter.post("/:id/health-measurements", (c) => HealthMeasurementController.create(c));
studentRouter.post("/:id/health-measurements/:measurementId/correct", (c) => HealthMeasurementController.correct(c));

studentRouter.post("/:id/health-notes", (c) => HealthNoteController.create(c));
studentRouter.get("/:id/health-notes", (c) => HealthNoteController.getList(c));
studentRouter.patch("/:id/health-notes/:noteId", (c) =>
  HealthNoteController.update(c),
);
studentRouter.patch("/:id/health-notes/delete/:noteId", (c) =>
  HealthNoteController.remove(c),
);
studentRouter.patch("/:id/health-notes/restore/:noteId", (c) =>
  HealthNoteController.restore(c),
);

studentRouter.put("/:id/special-needs-profile", (c) =>
  SpecialNeedsProfileController.save(c),
);
studentRouter.get("/:id/special-needs-profile", (c) =>
  SpecialNeedsProfileController.get(c),
);
studentRouter.patch("/:id/special-needs-profile/delete", (c) =>
  SpecialNeedsProfileController.remove(c),
);

studentRouter.post("/:id/vaccine-records", (c) =>
  VaccineRecordController.create(c),
);
studentRouter.get("/:id/vaccine-records", (c) =>
  VaccineRecordController.getList(c),
);
studentRouter.patch("/:id/vaccine-records/:vaccineId", (c) =>
  VaccineRecordController.update(c),
);
studentRouter.patch("/:id/vaccine-records/delete/:vaccineId", (c) =>
  VaccineRecordController.remove(c),
);
studentRouter.patch("/:id/vaccine-records/restore/:vaccineId", (c) =>
  VaccineRecordController.restore(c),
);

studentRouter.get("/:id/pc-activities", (c) => PCActivityController.getList(c));

studentRouter.get("/:id/support-assignments", (c) =>
  StudentSupportAssignmentController.getList(c),
);
studentRouter.post("/:id/support-assignments", (c) =>
  StudentSupportAssignmentController.assign(c),
);
studentRouter.patch("/:id/support-assignments/:assignmentId/end", (c) =>
  StudentSupportAssignmentController.end(c),
);
studentRouter.patch("/:id/support-assignments/:assignmentId/reactivate", (c) =>
  StudentSupportAssignmentController.reactivate(c),
);
studentRouter.patch("/:id/support-assignments/delete/:assignmentId", (c) =>
  StudentSupportAssignmentController.remove(c),
);
