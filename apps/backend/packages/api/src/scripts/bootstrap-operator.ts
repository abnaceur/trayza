import { HALL_ACCESS } from "../modules/hall-access";
import HallAccessService from "../modules/hall-access/service";
import { seedHallAccess } from "./seed-hall-access";
import { ExecArgs } from "@medusajs/framework/types";
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils";

/** Local-only bootstrap. Production provisioning requires the MFA/staff gate. */
export default async function bootstrapOperator({ container }: ExecArgs) {
  const database = new URL(process.env.DATABASE_URL!);
  if (
    process.env.NODE_ENV === "production" ||
    !["localhost", "127.0.0.1"].includes(database.hostname) ||
    database.port !== "25432"
  ) {
    throw new Error(
      "Operator demo bootstrap is restricted to the isolated local development database",
    );
  }
  const password = process.env.HALL_DEMO_PASSWORD;
  if (!password || password.length < 16)
    throw new Error("Local demo password is missing or too short");
  const email = "operator@hall.example";
  const users = container.resolve(Modules.USER);
  const auth = container.resolve(Modules.AUTH);
  const link = container.resolve(ContainerRegistrationKeys.LINK);
  const query = container.resolve(ContainerRegistrationKeys.QUERY);
  let [user] = await users.listUsers({ email });
  if (!user) {
    const identity = await auth.register("emailpass", {
      body: { email, password },
    });
    if (!identity.success || !identity.authIdentity)
      throw new Error(
        "Unable to register local operator identity; resolve existing identity before retrying",
      );
    user = await users.createUsers({
      email,
      first_name: "Local",
      last_name: "Operator",
    });
    await auth.updateAuthIdentities({
      id: identity.authIdentity.id,
      app_metadata: { ...identity.authIdentity.app_metadata, user_id: user.id },
    });
  }
  const {
    data: [current],
  } = await query.graph({
    entity: "user",
    fields: ["id", "rbac_roles.id"],
    filters: { id: user.id },
  });
  if (!current.rbac_roles?.some((role) => role?.id === "role_super_admin")) {
    await link.create({
      [Modules.USER]: { user_id: user.id },
      [Modules.RBAC]: { rbac_role_id: "role_super_admin" },
    });
  }
  await seedHallAccess(container);
  const hall = container.resolve<HallAccessService>(HALL_ACCESS);
  if (
    !(await hall.listHallAssignments({ actor_type: "user", actor_id: user.id }))
      .length
  )
    await hall.createHallAssignments({
      actor_type: "user",
      actor_id: user.id,
      role: "platform_admin",
      created_by: "local-bootstrap",
    });
  container
    .resolve(ContainerRegistrationKeys.LOGGER)
    .info(
      "Local operator ready: operator@hall.example. Password is HALL_DEMO_PASSWORD in the ignored API environment. Production MFA/staff provisioning is still required.",
    );
}
