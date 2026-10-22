import { Container, Heading, Text } from "@medusajs/ui";
import { CreditCard } from "@medusajs/icons";
import type { RouteConfig } from "@mercurjs/dashboard-sdk";
import { panelWebUrl } from "../../../../panel-web-url";
export const config: RouteConfig = {
  label: "Subscriptions",
  icon: CreditCard,
  rank: 2,
};
export default function SubscriptionsPage() {
  return (
    <Container className="flex flex-col gap-4">
      <Heading level="h1">Subscriptions / الاشتراكات</Heading>
      <Text>
        Manage each restaurant location’s plan, payment method, invoices and
        renewal.
      </Text>
      <a
        className="underline"
        href={`${panelWebUrl(import.meta.env.VITE_HALL_WEB_URL)}/subscriptions`}
      >
        Open subscription management / فتح إدارة الاشتراكات
      </a>
    </Container>
  );
}
