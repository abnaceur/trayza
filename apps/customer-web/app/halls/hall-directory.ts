import "server-only";
import { cache } from "react";
export type PublicHall = { id: string; name: string; name_ar: string; ordering_open: boolean; accent_color: string };
export const hallPath = (id: string) => `/halls/${({ hall_reem_mall: "reem-mall", hall_al_wahda_mall: "al-wahda-mall", hall_eat_and_drink: "eat-and-drink" } as Record<string, string>)[id] ?? encodeURIComponent(id)}`;
export const listHalls = cache(async (): Promise<PublicHall[]> => {
  const response = await fetch(`${process.env.HALL_API_URL || "http://127.0.0.1:29100"}/hall/catalog`, {
    cache: "no-store", signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error("Hall directory is temporarily unavailable");
  return (await response.json()).halls;
});
