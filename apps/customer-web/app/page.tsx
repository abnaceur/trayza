import QRCode from "qrcode";
import type { Metadata } from "next";
import LandingPage from "../components/marketing/landing-page";

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<{ lang?: string }>;
}): Promise<Metadata> {
  const ar = (await searchParams).lang === "ar";
  return {
    metadataBase: new URL(
      process.env.HALL_MARKETING_ORIGIN || "https://trayza.tech",
    ),
    title: ar
      ? "تريزا | القائمة والطلبات وخدمة المطعم"
      : "Trayza | Your menu. Every table. One connected service.",
    description: ar
      ? "قائمة رقمية بالعربية والإنجليزية، وطلبات الطاولات، وأدوات للمطبخ والصالة. اكتشف الباقات واحجز عرضاً."
      : "Branded English–Arabic menus, QR table ordering and connected kitchen workflows. Explore Trayza plans and book a demo.",
    robots: { index: true, follow: true },
    alternates: {
      canonical: ar ? "/?lang=ar" : "/",
      languages: { en: "/", ar: "/?lang=ar" },
    },
  };
}
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ lang?: string }>;
}) {
  const ar = (await searchParams).lang === "ar";
  const origin =
    process.env.HALL_MARKETING_ORIGIN ||
    process.env.HALL_WEB_ORIGIN ||
    (process.env.NODE_ENV === "production"
      ? "https://trayza.tech"
      : "http://127.0.0.1:3100");
  const demoUrl = new URL(ar ? "/demo?lang=ar" : "/demo", origin).href;
  const demoQr = await QRCode.toDataURL(demoUrl, {
    width: 160,
    margin: 4,
    errorCorrectionLevel: "M",
    color: { dark: "#203f35", light: "#ffffff" },
  });
  return <LandingPage ar={ar} demoQr={demoQr} />;
}
