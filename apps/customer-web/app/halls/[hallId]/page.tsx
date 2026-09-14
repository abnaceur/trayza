import { ReemDirectory } from "../reem-mall/restaurant-browser";
import { loadHallCatalog } from "../catalog-loader";
import { hallPresentation } from "./presentation";
export default async function Hall({ params }: { params: Promise<{ hallId: string }> }) {
  const { hallId } = await params;
  const hall = await hallPresentation(hallId);
  return <ReemDirectory presentation={hall} restaurants={await loadHallCatalog(hallId, "", [], undefined, true)} />;
}
