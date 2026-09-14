import { notFound } from "next/navigation";
import { RestaurantMenu } from "../../reem-mall/restaurant-browser";
import { loadHallCatalog } from "../../catalog-loader";
import { hallPresentation } from "../presentation";
export default async function Restaurant({ params }: { params: Promise<{ hallId: string; slug: string }> }) {
  const { hallId, slug } = await params;
  const hall = await hallPresentation(hallId);
  const [restaurant] = await loadHallCatalog(hallId, "", [], slug);
  if (!restaurant) notFound();
  return <RestaurantMenu presentation={hall} restaurant={restaurant} />;
}
