import { notFound } from "next/navigation";
import branding from "../../../../../../data/al-wahda-mall.json";
import { RestaurantMenu } from "../../reem-mall/restaurant-browser";
import { alWahdaCatalog } from "../catalog";
import { presentation } from "../presentation";
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return {
    title: `${branding.restaurants.find((r) => r.slug === slug)?.name ?? "Restaurant"} · Al Wahda Mall demo`,
  };
}
export default async function Restaurant({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const restaurant = (await alWahdaCatalog(slug)).find((r) => r.slug === slug);
  if (!restaurant) notFound();
  return (
    <RestaurantMenu
      restaurant={restaurant}
      presentation={{
        ...presentation,
        media: { [slug]: presentation.media[slug] },
      }}
    />
  );
}
