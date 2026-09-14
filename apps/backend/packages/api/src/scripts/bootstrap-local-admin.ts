import type { ExecArgs } from "@medusajs/framework/types";
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils";
import {
  approveSellerWorkflow,
  createSellerAccountWorkflow,
} from "@mercurjs/core/workflows";
import { HALL_ACCESS } from "../modules/hall-access";
import HallAccessService from "../modules/hall-access/service";

const email = "admin@hall.example";

/** Creates one local credential that can sign in as both staff and vendor. */
export default async function bootstrapLocalAdmin({ container }: ExecArgs) {
  const database = new URL(process.env.DATABASE_URL!);
  if (
    process.env.NODE_ENV === "production" ||
    !["localhost", "127.0.0.1"].includes(database.hostname) ||
    database.port !== "25432"
  )
    throw new Error("Local admin bootstrap only accepts the isolated development database");

  const password = process.env.HALL_LOCAL_ADMIN_PASSWORD;
  if (!password || password.length < 8)
    throw new Error("Set HALL_LOCAL_ADMIN_PASSWORD to at least 8 characters");

  const auth = container.resolve(Modules.AUTH);
  const users = container.resolve(Modules.USER);
  const query = container.resolve(ContainerRegistrationKeys.QUERY);
  const link = container.resolve(ContainerRegistrationKeys.LINK);
  const hall = container.resolve<HallAccessService>(HALL_ACCESS);

  const [provider] = await auth.listProviderIdentities({
    provider: "emailpass",
    entity_id: email,
  });
  const identity = provider
    ? await auth.authenticate("emailpass", { body: { email, password } })
    : await auth.register("emailpass", { body: { email, password } });
  if (!identity.success || !identity.authIdentity)
    throw new Error("The existing local admin credential has a different password");

  let [user] = await users.listUsers({ email });
  if (!user)
    user = await users.createUsers({
      email,
      first_name: "Local",
      last_name: "Administrator",
    });

  const {
    data: [currentUser],
  } = await query.graph({
    entity: "user",
    fields: ["id", "rbac_roles.id"],
    filters: { id: user.id },
  });
  if (!currentUser.rbac_roles?.some((role) => role?.id === "role_super_admin"))
    await link.create({
      [Modules.USER]: { user_id: user.id },
      [Modules.RBAC]: { rbac_role_id: "role_super_admin" },
    });

  const [venue] = await hall.listHallVenues({ id: "hall_courtyard" });
  if (!venue) throw new Error("Run the local database seed before creating the admin account");

  const {
    data: [existingSeller],
  } = await query.graph({
    entity: "seller",
    fields: ["id"],
    filters: { email },
  });
  let seller: { id: string } | undefined = existingSeller;
  if (!seller) {
    const { result } = await createSellerAccountWorkflow(container).run({
      input: {
        auth_identity_id: identity.authIdentity.id,
        member_email: email,
        first_name: "Local",
        last_name: "Administrator",
        seller: {
          name: "Local Admin Vendor",
          email,
          currency_code: "aed",
          description: "Local development-only vendor account",
        },
      },
    });
    seller = result;
    await approveSellerWorkflow(container).run({ input: { seller_id: seller.id } });
  }

  const {
    data: [member],
  } = await query.graph({
    entity: "member",
    fields: ["id"],
    filters: { email },
  });
  if (!member) throw new Error("Local admin vendor member was not created");

  const refreshed = await auth.authenticate("emailpass", {
    body: { email, password },
  });
  if (!refreshed.success || !refreshed.authIdentity)
    throw new Error("Unable to verify the local admin credential");
  await auth.updateAuthIdentities({
    id: refreshed.authIdentity.id,
    app_metadata: {
      ...refreshed.authIdentity.app_metadata,
      user_id: user.id,
      member_id: member.id,
    },
  });

  let [vendor] = await hall.listHallVendors({ seller_id: seller.id });
  if (!vendor)
    vendor = await hall.createHallVendors({
      venue_id: venue.id,
      seller_id: seller.id,
    });

  const userAssignments = await hall.listHallAssignments({
    actor_type: "user",
    actor_id: user.id,
  });
  if (!userAssignments.some((assignment) => assignment.role === "platform_admin"))
    await hall.createHallAssignments({
      actor_type: "user",
      actor_id: user.id,
      role: "platform_admin",
      created_by: "local-admin-bootstrap",
    });

  const memberAssignments = await hall.listHallAssignments({
    actor_type: "member",
    actor_id: member.id,
  });
  if (
    !memberAssignments.some(
      (assignment) =>
        assignment.role === "vendor_admin" && assignment.vendor_id === vendor.id,
    )
  )
    await hall.createHallAssignments({
      actor_type: "member",
      actor_id: member.id,
      role: "vendor_admin",
      venue_id: venue.id,
      vendor_id: vendor.id,
      created_by: "local-admin-bootstrap",
    });

  container.resolve(ContainerRegistrationKeys.LOGGER).info(
    "Local admin ready: admin@hall.example can sign in as staff or vendor.",
  );
}
