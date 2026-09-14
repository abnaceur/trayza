import { Module } from "@medusajs/framework/utils";
import service from "./service";
export const HALL_OPERATIONS = "hallOperations";
export default Module(HALL_OPERATIONS, { service });
