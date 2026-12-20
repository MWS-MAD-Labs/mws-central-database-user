import type { IepCatalogItem, IepCatalogKind } from "../generated/prisma/client";

export type IepCatalogItemResponse = {
  id: string;
  kind: IepCatalogKind;
  label: string;
  position: number;
  is_active: boolean;
};

export type IepCatalogListRequest = {
  page: number;
  size: number;
  kind?: IepCatalogKind;
  include_inactive?: boolean;
};

export type CreateIepCatalogItemRequest = {
  kind: IepCatalogKind;
  label: string;
  position?: number;
};

export type UpdateIepCatalogItemRequest = {
  id: string;
  label?: string;
  position?: number;
  is_active?: boolean;
};

export const toIepCatalogItemResponse = (row: IepCatalogItem): IepCatalogItemResponse => ({
  id: row.id,
  kind: row.kind,
  label: row.label,
  position: row.position,
  is_active: row.is_active,
});
