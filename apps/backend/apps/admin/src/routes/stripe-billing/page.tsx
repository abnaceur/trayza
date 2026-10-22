import { Container, Heading, Text } from "@medusajs/ui";
import { CreditCard } from "@medusajs/icons";
import type { RouteConfig } from "@mercurjs/dashboard-sdk";
import { panelWebUrl } from "../../../../panel-web-url";

export const config: RouteConfig = {
  label: "Stripe billing",
  icon: CreditCard,
  rank: 1,
};

export default function StripeBillingPage() {
  return (
    <Container className="flex flex-col gap-4">
      <Heading level="h1">Stripe billing / فوترة Stripe</Heading>
      <Text>
        Manage sandbox and live credentials for Trayza subscriptions in the
        secure platform settings workspace. Platform administrator access,
        verified MFA and password confirmation are required.
      </Text>
      <Text>
        Manage restaurant subscriptions, plans, trials, offers and coupons.
        Restaurant order payments have separate settings.
      </Text>
      <a
        className="underline"
        href={`${panelWebUrl(import.meta.env.VITE_HALL_WEB_URL)}/subscriptions`}
      >
        Open subscriptions / فتح الاشتراكات
      </a>
      <a
        className="underline"
        href={`${panelWebUrl(import.meta.env.VITE_HALL_WEB_URL)}/billing-settings`}
      >
        Open Stripe settings / فتح إعدادات Stripe
      </a>
    </Container>
  );
}
