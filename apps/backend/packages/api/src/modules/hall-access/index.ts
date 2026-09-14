import { Module } from "@medusajs/framework/utils";
import HallAccessService from "./service";
export const HALL_ACCESS = "hallAccess";
export default Module(HALL_ACCESS, { service: HallAccessService });
