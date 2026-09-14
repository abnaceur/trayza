import { notFound } from "next/navigation";
import catalog from "../../../../../../data/reem-mall.json";
import { RestaurantMenu } from "../restaurant-browser";
import { reemCatalog } from "../catalog";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return {
    title: `${catalog.restaurants.find((r) => r.slug === slug)?.name ?? "Restaurant"} · Reem Mall demo`,
  };
}
export default async function Restaurant({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const restaurant = (await reemCatalog(slug)).find((r) => r.slug === slug);
  if (!restaurant) notFound();
  return <RestaurantMenu restaurant={restaurant} />;
}
