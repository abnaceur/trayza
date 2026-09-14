import HallKitchenDevice from "./models/kitchen-device";
import HallTrackingToken from "./models/tracking-token";
import HallFulfillmentIssue from "./models/fulfillment-issue";
import HallPaymentAttempt from "./models/payment-attempt";
import HallMockTransaction from "./models/mock-transaction";
import HallMasterOrder from "./models/master-order";
import HallVendorOrder from "./models/vendor-order";
import HallOrderAudit from "./models/order-audit";
import HallOrderCommand from "./models/order-command";
import HallOutbox from "./models/outbox";
import HallKitchenTicket from "./models/kitchen-ticket";
import { MedusaService } from "@medusajs/framework/utils";
import HallGuestSession from "./models/guest-session";
import HallGuestCart from "./models/guest-cart";
import HallCartCommand from "./models/cart-command";
export default class HallOrderingService extends MedusaService({
  HallKitchenDevice,
  HallTrackingToken,
  HallFulfillmentIssue,
  HallPaymentAttempt,
  HallMockTransaction,
  HallMasterOrder,
  HallVendorOrder,
  HallOrderAudit,
  HallOrderCommand,
  HallOutbox,
  HallKitchenTicket,
  HallGuestSession,
  HallGuestCart,
  HallCartCommand,
}) {}
