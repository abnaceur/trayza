import { ReemDirectory } from "../reem-mall/restaurant-browser";
import { alWahdaCatalog } from "./catalog";
import { presentation } from "./presentation";
export const metadata = { title: "Al Wahda Mall · Explore the dining halls" };
export default async function AlWahdaMall() {
  const restaurants = (await alWahdaCatalog(undefined, true)).map((r) => ({
    ...r,
    items: [],
  }));
  const media = Object.fromEntries(
    Object.entries(presentation.media).map(([slug, assets]) => [
      slug,
      { logo: assets.logo, items: {} },
    ]),
  );
  return (
    <ReemDirectory
      restaurants={restaurants}
      presentation={{ ...presentation, media }}
    />
  );
}
