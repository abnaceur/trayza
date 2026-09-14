import type { ExecArgs } from "@medusajs/framework/types";
import { Modules } from "@medusajs/framework/utils";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { HALL_ACCESS } from "../modules/hall-access";
import HallAccessService from "../modules/hall-access/service";
export default async function run({ container }: ExecArgs) {
  const db = new URL(process.env.DATABASE_URL!);
  if (process.env.NODE_ENV !== "development" || process.env.HALL_ENABLE_MOCK !== "true" ||
    !["localhost", "127.0.0.1"].includes(db.hostname) || db.port !== "25432") throw new Error("LOCAL_DEMO_ONLY");
  const path = resolve(process.cwd(), "../../../../.hall-secrets/stakeholder-video.json");
  if (!existsSync(path)) writeFileSync(path, JSON.stringify({ email: "stakeholder-video@hall.example", password: randomBytes(24).toString("base64url") }), { mode: 0o600, flag: "wx" });
  const credential = JSON.parse(readFileSync(path, "utf8"));
  const users = container.resolve(Modules.USER), auth = container.resolve(Modules.AUTH);
  let [user] = await users.listUsers({ email: credential.email });
  if (!user) {
    const identity = await auth.register("emailpass", { body: credential });
    if (!identity.success || !identity.authIdentity) throw new Error("DEMO_REGISTRATION_FAILED");
    user = await users.createUsers({ email: credential.email, first_name: "Stakeholder", last_name: "Demo" });
    await auth.updateAuthIdentities({ id: identity.authIdentity.id, app_metadata: { ...identity.authIdentity.app_metadata, user_id: user.id } });
  }
  const hall = container.resolve<HallAccessService>(HALL_ACCESS);
  if (!(await hall.listHallAssignments({ actor_type: "user", actor_id: user.id, venue_id: "hall_al_wahda_mall" })).length)
    await hall.createHallAssignments({ actor_type: "user", actor_id: user.id, venue_id: "hall_al_wahda_mall", role: "venue_admin", created_by: "stakeholder-video-local-bootstrap", expires_at: new Date(Date.now() + 86400000) });
  console.log("Dedicated local video administrator ready; assignment expires after 24 hours. Credentials remain private.");
}
