import { useRef, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Container,
  Heading,
  Text,
  Button,
  Badge,
  Select,
  Input,
  Label,
  toast,
} from "@medusajs/ui";
import { ShoppingBag } from "@medusajs/icons";
import type { RouteConfig } from "@mercurjs/dashboard-sdk";
import { client } from "../../lib/client";
import { PanelLanguageToggle, usePanelLocale } from "../../../../panel-locale";
import type { vendorStates } from "../../../../../packages/api/src/lib/order-state";

export const config: RouteConfig = {
  label: "Food hall orders",
  icon: ShoppingBag,
  rank: 1,
};
type Status = (typeof vendorStates)[number];
type Ticket = {
  id: string;
  number: string;
  status: Status;
  version: number;
  fulfillment: string;
  table_label: string;
  prep_minutes: number;
  lines: {
    line_id: string;
    name: string;
    quantity: number;
    notes: string;
    modifiers: { name: string }[];
  }[];
};
const next: Partial<Record<Status, { status: Status; label: string }>> = {
  NEW: { status: "ACCEPTED", label: "Accept order" },
  ACCEPTED: { status: "PREPARING", label: "Start preparing" },
  PREPARING: { status: "READY", label: "Mark ready" },
};
export default function FoodOrdersPage() {
  const { t } = usePanelLocale();
  const cache = useQueryClient();
  const [vendorId, setVendorId] = useState("");
  const [cursor, setCursor] = useState<string | undefined>();
  const [history, setHistory] = useState<(string | undefined)[]>([]);
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const pending = useRef<{ signature: string; key: string } | null>(null);
  const access = useQuery({
    queryKey: ["hall-menu-access"],
    queryFn: async () =>
      (await client.hall.staff.access.query()) as {
        vendors: { id: string; venue_id: string; name: string }[];
        assignments: { role: string; vendorId: string | null }[];
      },
    retry: false,
  });
  const vendors = (access.data?.vendors || []).filter((v) =>
    access.data?.assignments.some(
      (a) => a.role === "vendor_admin" && a.vendorId === v.id,
    ),
  );
  const vendor = vendors.find((v) => v.id === vendorId) || vendors[0];
  const orders = useQuery({
    queryKey: ["hall-orders", vendor?.id, cursor],
    queryFn: async () =>
      (await client.hall.operations.orders.query({
        venue_id: vendor!.venue_id,
        vendor_id: vendor!.id,
        ...(cursor ? { cursor } : {}),
      })) as { orders: Ticket[]; next_cursor: string | null },
    enabled: !!vendor,
    refetchInterval: 5000,
    retry: false,
  });
  const change = useMutation({
    mutationFn: async ({
      ticket,
      status,
    }: {
      ticket: Ticket;
      status: Status;
    }) => {
      const reason =
        status === "REJECTED"
          ? reasons[ticket.id]?.trim()
          : `Vendor ${status.toLowerCase()} order`;
      if (!reason || reason.length < 3)
        throw new Error("Enter a rejection reason (at least 3 characters).");
      const command = {
        id: ticket.id,
        version: ticket.version,
        reason,
        command: { action: "transition" as const, status },
      };
      const signature = JSON.stringify(command);
      if (pending.current?.signature !== signature)
        pending.current = { signature, key: crypto.randomUUID() };
      return client.hall.operations.orders.mutate({
        ...command,
        key: pending.current.key,
      });
    },
    onSuccess: async () => {
      pending.current = null;
      await cache.invalidateQueries({ queryKey: ["hall-orders"] });
      toast.success(t("Order updated"));
    },
    onError: async (error: unknown) => {
      const status = (error as { status?: number }).status;
      toast.error(
        status === 409
          ? "Order changed. Review the refreshed ticket before retrying."
          : status === 403
            ? "You cannot perform this action."
            : error instanceof Error && error.message.startsWith("Enter ")
              ? error.message
              : "Could not update the order. Check your connection and retry.",
      );
      await cache.invalidateQueries({ queryKey: ["hall-orders"] });
    },
  });
  return (
    <div className="flex flex-col gap-y-3">
      <Container className="flex flex-col gap-y-3">
        <PanelLanguageToggle />
        <Heading>{t("Food hall orders")}</Heading>
        <Text className="text-ui-fg-subtle">
          {" "}
          {t(
            "Paid customer orders appear here automatically. Updates are sent to customer tracking. Table delivery is completed by an authorized floor runner.",
          )}{" "}
        </Text>
        {vendors.length > 0 && (
          <Select
            value={vendor?.id}
            onValueChange={(id) => {
              setVendorId(id);
              setCursor(undefined);
              setHistory([]);
            }}
          >
            <Select.Trigger aria-label="Restaurant" data-testid="orders-vendor">
              <Select.Value />
            </Select.Trigger>
            <Select.Content>
              {vendors.map((v) => (
                <Select.Item key={v.id} value={v.id}>
                  {v.name}
                </Select.Item>
              ))}
            </Select.Content>
          </Select>
        )}
        {(access.isError || orders.isError) && (
          <Text role="alert">
            {" "}
            {t(
              "Orders could not be refreshed. Check your connection or sign in again. Actions are disabled until refreshed.",
            )}{" "}
          </Text>
        )}
        {(access.isLoading || orders.isLoading) && (
          <Text role="status">{t("Loading orders…")}</Text>
        )}
        {!access.isLoading && !access.isError && !vendor && (
          <Text>
            {" "}
            {t(
              "No restaurant assignment. Ask your hall administrator for access.",
            )}{" "}
          </Text>
        )}
        <Button
          variant="secondary"
          data-testid="refresh-orders"
          onClick={() => {
            void access.refetch();
            void orders.refetch();
          }}
          disabled={!vendor || change.isPending}
        >
          {" "}
          {t("Refresh orders")}{" "}
        </Button>
      </Container>
      {orders.data?.orders.length === 0 && (
        <Container>
          <Text>
            {" "}
            {t(
              "No orders on this page. Confirmed payments create kitchen tickets automatically.",
            )}{" "}
          </Text>
        </Container>
      )}
      {orders.data?.orders.map((ticket) => {
        const action =
          ticket.status === "READY" && ticket.fulfillment === "pickup"
            ? { status: "COLLECTED" as const, label: "Confirm collected" }
            : next[ticket.status];
        return (
          <Container
            key={ticket.id}
            className="flex flex-col gap-y-3"
            data-testid="food-order-ticket"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Heading level="h2">#{ticket.number}</Heading>
              <Badge>{t(ticket.status.replaceAll("_", " "))}</Badge>
            </div>
            <Text>
              {ticket.fulfillment === "pickup"
                ? t("Self pickup")
                : `${t("Table delivery")} · ${ticket.table_label}`}{" "}
              · {ticket.prep_minutes} {t("min")}{" "}
            </Text>
            {ticket.lines.map((line) => (
              <div key={line.line_id}>
                <Text weight="plus">
                  {line.quantity} × {line.name}
                </Text>
                {line.modifiers.length > 0 && (
                  <Text size="small">
                    {line.modifiers.map((m) => m.name).join(", ")}
                  </Text>
                )}
                {line.notes && (
                  <Text size="small">
                    {t("Customer note:")} {line.notes}
                  </Text>
                )}
              </div>
            ))}
            {action && (
              <Button
                data-testid={`order-${action.status.toLowerCase()}`}
                disabled={
                  change.isPending || orders.isError || orders.isFetching
                }
                onClick={() => change.mutate({ ticket, status: action.status })}
              >
                {t(action.label)}
              </Button>
            )}
            {ticket.status === "READY" &&
              ticket.fulfillment === "table_delivery" && (
                <Text role="status">
                  {" "}
                  {t(
                    "Ready for floor runner collection. The runner claims and delivers this order from the runner workspace.",
                  )}{" "}
                </Text>
              )}
            {ticket.status === "NEW" && (
              <div className="flex flex-col gap-y-2">
                <Label htmlFor={`reason-${ticket.id}`}>
                  {" "}
                  {t("Unable to fulfil? Explain why")}{" "}
                </Label>
                <Input
                  id={`reason-${ticket.id}`}
                  data-testid="rejection-reason"
                  maxLength={500}
                  value={reasons[ticket.id] || ""}
                  onChange={(e) =>
                    setReasons({ ...reasons, [ticket.id]: e.target.value })
                  }
                />
                <Button
                  variant="danger"
                  data-testid="reject-order"
                  disabled={
                    change.isPending ||
                    orders.isError ||
                    orders.isFetching ||
                    (reasons[ticket.id]?.trim().length || 0) < 3
                  }
                  onClick={() => change.mutate({ ticket, status: "REJECTED" })}
                >
                  {" "}
                  {t("Reject order & request refund")}{" "}
                </Button>
              </div>
            )}
          </Container>
        );
      })}
      <div className="flex gap-2">
        <Button
          variant="secondary"
          data-testid="previous-orders"
          disabled={!history.length || change.isPending}
          onClick={() => {
            setCursor(history.at(-1));
            setHistory(history.slice(0, -1));
          }}
        >
          {" "}
          {t("Previous")}{" "}
        </Button>
        <Button
          variant="secondary"
          data-testid="next-orders"
          disabled={!orders.data?.next_cursor || change.isPending}
          onClick={() => {
            setHistory([...history, cursor]);
            setCursor(orders.data!.next_cursor!);
          }}
        >
          {" "}
          {t("Next")}{" "}
        </Button>
      </div>
    </div>
  );
}
