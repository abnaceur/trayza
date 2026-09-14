import type { Metadata } from "next";
import { reemCatalog } from "./catalog";
import { ReemDirectory } from "./restaurant-browser";

export const metadata: Metadata = {
  title: "Reem Mall · Explore the dining hall",
};
export default async function ReemMall() {
  return <ReemDirectory restaurants={await reemCatalog(undefined, true)} />;
}
