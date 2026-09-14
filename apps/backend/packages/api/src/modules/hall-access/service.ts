import { MedusaService } from "@medusajs/framework/utils";
import {
  HallVenue,
  HallVendor,
  HallAssignment,
  HallSession,
  HallAccessAudit,
  HallAccessToken,
  HallAccessMail,
} from "./models";
export default class HallAccessService extends MedusaService({
  HallVenue,
  HallVendor,
  HallAssignment,
  HallSession,
  HallAccessAudit,
  HallAccessToken,
  HallAccessMail,
}) {}
