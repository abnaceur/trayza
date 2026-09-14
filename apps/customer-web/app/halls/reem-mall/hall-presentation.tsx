"use client";
import { createContext, useContext, type ReactNode } from "react";
import reemMedia from "../../../../../data/reem-mall-media.json";

type Asset = { src: string; sourceUrl: string; sourcePage: string };
export type HallPresentation = {
  slug: string;
  name: string;
  brand: string;
  location: string;
  introduction: string;
  image: string | null;
  directoryUrl: string;
  media: Record<
    string,
    { logo?: Asset | null; hero?: Asset | null; items: Record<string, Asset> }
  >;
};
const Context = createContext<HallPresentation>({
  slug: "reem-mall",
  name: "Reem Mall",
  brand: "REEM",
  location: "Al Reem Island · Abu Dhabi",
  introduction:
    "Discover the restaurants, cafés and sweet stops at Reem Mall. Find your next table, coffee break or favourite bite.",
  image: "/images/reem-mall/mall-introduction.jpg",
  directoryUrl: "https://www.reemmall.ae/dine/",
  media: reemMedia.restaurants,
});
export const useHallPresentation = () => useContext(Context);
export function HallPresentationProvider({
  value,
  children,
}: {
  value: HallPresentation;
  children: ReactNode;
}) {
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
