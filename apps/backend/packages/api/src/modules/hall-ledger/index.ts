import { Module } from "@medusajs/framework/utils";
import HallLedgerService from "./service";
export const HALL_LEDGER = "hallLedger";
export default Module(HALL_LEDGER, { service: HallLedgerService });
