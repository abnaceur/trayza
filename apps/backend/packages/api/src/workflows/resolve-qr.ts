import {
  createStep,
  StepResponse,
  createWorkflow,
  WorkflowResponse,
} from "@medusajs/framework/workflows-sdk";
import { accessDb } from "../lib/staff-session";
import { qrContext } from "../lib/qr-context";
const resolve = createStep(
  "hall-resolve-qr",
  async (token: string, { container }) => {
    const data = await accessDb(container).transaction(async (trx) => {
      const { qr, table, zone, venue, profile, ordering_open } =
        await qrContext(trx, token);
      await trx("hall_qr_code")
        .where({ id: qr.id })
        .update({
          last_scan_at: new Date(),
          scan_count: trx.raw("scan_count + 1"),
        });
      return {
        venue: {
          name: venue.name,
          name_ar: profile?.name_ar || venue.name,
          currency: venue.currency,
          timezone: venue.timezone,
        },
        table: { label: table.label, label_ar: table.label_ar },
        zone: { name: zone.name, name_ar: zone.name_ar },
        ordering_open,
        closure_message: profile?.closure_message || "",
        fulfillment: {
          table_delivery: profile?.table_delivery ?? true,
          pickup: profile?.pickup ?? true,
        },
      };
    });
    return new StepResponse(data);
  },
);
export const resolveQr = createWorkflow(
  { name: "hall-resolve-qr", store: false },
  function (token: string) {
    return new WorkflowResponse(resolve(token));
  },
);
