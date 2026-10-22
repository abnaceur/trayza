import { notFound } from "next/navigation";
import { EatAndDrinkRestaurant } from "../restaurant";
export default async function Restaurant({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  if ((await params).slug !== "hv_eat_and_drink") notFound();
  return <EatAndDrinkRestaurant />;
}
