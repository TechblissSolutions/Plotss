"use server";

import { getWarehouseDetails } from "@/lib/db/warehouse";

export async function readComparisonWarehouses(ids: string[]) {
  if (!Array.isArray(ids) || ids.length < 1 || ids.length > 3 ||
      ids.some((id) => typeof id !== "string" || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id))) return {};
  return getWarehouseDetails([...new Set(ids)]);
}
