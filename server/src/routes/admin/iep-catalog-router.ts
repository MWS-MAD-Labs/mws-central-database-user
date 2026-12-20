import { Hono } from "hono";
import { IepCatalogController } from "../../controller/admin/iep-catalog-controller";
import type { AdminVariables } from "../../type/hono-context";

export const iepCatalogRouter = new Hono<{ Variables: AdminVariables }>();
iepCatalogRouter.get("/", (c) => IepCatalogController.list(c));
iepCatalogRouter.post("/", (c) => IepCatalogController.create(c));
iepCatalogRouter.patch("/:id", (c) => IepCatalogController.update(c));
