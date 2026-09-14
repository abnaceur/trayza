import "server-only";
import { cache } from "react";
import branding from "../../../../../data/reem-mall.json";
import { loadHallCatalog } from "../catalog-loader";

export const reemCatalog = cache((slug?: string, summary = false) =>
  loadHallCatalog("hall_reem_mall", "hv_reem_", branding.restaurants, slug, summary),
);
