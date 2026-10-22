import type { Metadata } from "next";
import GuestDemo from "../../components/marketing/guest-demo";
export const metadata: Metadata = {
  title: "Trayza · Interactive guest demo",
  robots: { index: false, follow: true },
};
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ lang?: string }>;
}) {
  return <GuestDemo ar={(await searchParams).lang === "ar"} />;
}
