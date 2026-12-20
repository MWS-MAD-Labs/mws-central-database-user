import { Hono } from "hono";
import type { AdminVariables } from "../../type/hono-context";
import { MasterReligionController } from "../../controller/admin/master-religion-controller";

export const religionRouter = new Hono<{ Variables: AdminVariables }>();
religionRouter.get("/", (c) => MasterReligionController.list(c));
religionRouter.post("/", (c) => MasterReligionController.create(c));
religionRouter.patch("/:id", (c) => MasterReligionController.update(c));
