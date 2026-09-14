import "server-only";
import { cache } from "react";
import branding from "../../../../../data/al-wahda-mall.json";
import { loadHallCatalog } from "../catalog-loader";

export const alWahdaCatalog = cache((slug?: string, summary = false) =>
  loadHallCatalog("hall_al_wahda_mall", "hv_wahda_", branding.restaurants, slug, summary),
);
