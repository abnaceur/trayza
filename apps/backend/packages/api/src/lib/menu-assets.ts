import path from "node:path";
export function assetDirectory() {
  const dir = process.env.HALL_ASSET_DIR;
  if (process.env.NODE_ENV === "production" && (!dir || !path.isAbsolute(dir)))
    throw new Error("Persistent HALL_ASSET_DIR required");
  return dir || path.resolve(process.cwd(), "private/hall-assets");
}
