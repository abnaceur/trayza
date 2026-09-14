import type { ExecArgs } from "@medusajs/framework/types";
import { Modules } from "@medusajs/framework/utils";
import { writeFile } from "node:fs/promises";
import { trainingOrder } from "./lib/training-order";
import { HALL_ACCESS } from "../modules/hall-access";
import HallAccessService from "../modules/hall-access/service";
import { issueOrderAccess } from "../workflows/order-access";
export default async function createTrainingOrder({ container }: ExecArgs) {
  process.env.HALL_ENABLE_MOCK = "true";
  const result = await trainingOrder(container);
  const users = container.resolve(Modules.USER),
    auth = container.resolve(Modules.AUTH),
    hall = container.resolve<HallAccessService>(HALL_ACCESS),
    email = "runner@hall.example";
  let [user] = await users.listUsers({ email });
  if (!user) {
    const registered = await auth.register("emailpass", {
      body: { email, password: process.env.HALL_DEMO_PASSWORD! },
    });
    if (!registered.success || !registered.authIdentity)
      throw new Error("LOCAL_RUNNER_IDENTITY_UNAVAILABLE");
    user = await users.createUsers({
      email,
      first_name: "Local",
      last_name: "Runner",
    });
    await auth.updateAuthIdentities({
      id: registered.authIdentity.id,
      app_metadata: { user_id: user.id },
    });
  }
  if (
    !(
      await hall.listHallAssignments({
        actor_type: "user",
        actor_id: user.id,
        role: "floor_runner",
      })
    ).length
  )
    await hall.createHallAssignments({
      actor_type: "user",
      actor_id: user.id,
      role: "floor_runner",
      venue_id: "hall_courtyard",
      created_by: "local-training",
    });
  if (process.env.HALL_TRAINING_OUTPUT) {
    const { result: access } = await issueOrderAccess(container).run({
      throwOnError: true,
      input: { master_id: result.master_id, credential: result.credential },
    });
    await writeFile(
      process.env.HALL_TRAINING_OUTPUT,
      JSON.stringify({
        master_id: result.master_id,
        number: result.number,
        tracking_token: access.issued_tracking,
      }),
      { mode: 0o600, flag: "wx" },
    );
  }
  container
    .resolve("logger")
    .info(
      `Created fictional training order #${result.number}; no payment was taken.`,
    );
}
