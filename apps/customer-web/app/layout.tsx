import { connection } from "next/server";
import type { Metadata } from "next";
import ServiceWorker from "../components/service-worker";
import "@fontsource/dm-sans/400.css";
import "@fontsource/dm-sans/500.css";
import "@fontsource/dm-sans/600.css";
import "@fontsource/dm-sans/700.css";
import "@fontsource/noto-sans-arabic/400.css";
import "@fontsource/noto-sans-arabic/600.css";
import "@hall/ui/tokens.css";
import "./globals.css";
export const metadata: Metadata = {
  title: "Trayza · Every kitchen, one table",
  description:
    "Scan your table, choose from every kitchen, and follow your order.",
  applicationName: "Trayza",
  icons: {
    icon: "/icons/trayza-32.png",
    apple: "/icons/trayza-180.png",
  },
  robots: { index: false, follow: false },
};
export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  await connection();
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <a className="skip-link" href="#main">
          <span lang="en">Skip to content</span> ·{" "}
          <span lang="ar">تجاوز إلى المحتوى</span>
        </a>
        <ServiceWorker />
        {children}
      </body>
    </html>
  );
}
