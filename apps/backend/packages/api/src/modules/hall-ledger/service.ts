import { MedusaService } from "@medusajs/framework/utils";
import HallLedgerJournal from "./models/journal";
import HallLedgerEntry from "./models/entry";
import HallSettlementPeriod from "./models/settlement";
import HallProviderStatement from "./models/evidence";
import HallBankSettlement from "./models/bank-settlement";
export default class HallLedgerService extends MedusaService({
  HallLedgerJournal,
  HallLedgerEntry,
  HallSettlementPeriod,
  HallProviderStatement,
  HallBankSettlement,
}) {}
