import { MedusaService } from "@medusajs/framework/utils";
import HallVenueProfile from "./models/venue-profile";
import HallSeatingZone from "./models/seating-zone";
import HallTable from "./models/table";
import HallQrCode from "./models/qr-code";
import HallOperationAudit from "./models/operation-audit";
import HallCommand from "./models/command";
import HallVendorContract from "./models/vendor-contract";
import HallOperationalSettings from "./models/operational-settings";
import HallOrderCorrection from "./models/correction";
import HallRefundRequest from "./models/refund-request";
import HallNotification from "./models/notification";
export default class HallOperationsService extends MedusaService({
  HallVenueProfile,
  HallSeatingZone,
  HallTable,
  HallQrCode,
  HallOperationAudit,
  HallCommand,
  HallVendorContract,
  HallOperationalSettings,
  HallOrderCorrection,
  HallRefundRequest,
  HallNotification,
}) {}
