import { defineWidgetConfig } from "@mercurjs/dashboard-sdk";
import { Container, Heading, Text, Button } from "@medusajs/ui";
import { Link } from "react-router-dom";

export const config = defineWidgetConfig({ zone: "product.list.before" });
export default function FoodMenuBanner() {
  return (
    <Container className="mb-2">
      <Heading level="h2">Looking for your restaurant menu?</Heading>
      <Text className="text-ui-fg-subtle">
        Food-hall dishes are managed separately from marketplace products. Open
        Food hall menu to see your dishes, prices and service options.
      </Text>
      <Button asChild variant="secondary" className="mt-3">
        <Link to="/food-menu" data-testid="open-food-menu">
          Open food hall menu
        </Link>
      </Button>
    </Container>
  );
}
