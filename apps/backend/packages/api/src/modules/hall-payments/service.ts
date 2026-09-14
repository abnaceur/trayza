import { MedusaService } from "@medusajs/framework/utils";
import HallPaymentConfiguration from "./models/configuration";
import HallPaymentWebhook from "./models/webhook";
import HallPaymentAudit from "./models/audit";
import HallRefund from "./models/refund";
import HallPaymentCommand from "./models/command";
import HallPaymentPolicy from "./models/policy";
export default class HallPaymentsService extends MedusaService({
  HallPaymentConfiguration,
  HallPaymentWebhook,
  HallPaymentAudit,
  HallRefund,
  HallPaymentCommand,
  HallPaymentPolicy,
}) {}
