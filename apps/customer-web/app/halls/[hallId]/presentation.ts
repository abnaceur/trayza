import "server-only";
import { notFound } from "next/navigation";
import { listHalls } from "../hall-directory";
import type { HallPresentation } from "../reem-mall/hall-presentation";
export async function hallPresentation(id: string): Promise<HallPresentation> {
  const hall = (await listHalls()).find((hall) => hall.id === id);
  if (!hall) notFound();
  return {
    slug: hall.id, name: hall.name, brand: hall.name, location: hall.name,
    introduction: "Explore the restaurants and their latest menus. Scan your table QR code when you are ready to order.",
    image: null, directoryUrl: "", media: {},
  };
}
