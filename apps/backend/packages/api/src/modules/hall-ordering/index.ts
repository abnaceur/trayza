import { Module } from "@medusajs/framework/utils";
import service from "./service";
export const HALL_ORDERING = "hallOrdering";
export default Module(HALL_ORDERING, { service });
