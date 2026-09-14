import { Module } from "@medusajs/framework/utils";
import service from "./service";
export const HALL_MENU = "hallMenu";
export default Module(HALL_MENU, { service });
