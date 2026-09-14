import { Module } from "@medusajs/framework/utils";
import HallPaymentsService from "./service";
export const HALL_PAYMENTS = "hallPayments";
export default Module(HALL_PAYMENTS, { service: HallPaymentsService });
