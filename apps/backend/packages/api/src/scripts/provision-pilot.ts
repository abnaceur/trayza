import { randomUUID } from "node:crypto";
import type { ExecArgs } from "@medusajs/framework/types";
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils";
import { accessDb } from "../lib/staff-session";
/** Deployment-console bootstrap. Reads temporary secret-file inputs, never CLI passwords.
 * Creates an empty closed venue; privileged HTTP access still requires MFA. */
export default async function provisionPilot({ container }: ExecArgs) {
  const email = process.env.HALL_BOOTSTRAP_EMAIL?.trim().toLowerCase(),
    password = process.env.HALL_BOOTSTRAP_PASSWORD;
  const name = process.env.HALL_BOOTSTRAP_VENUE_NAME?.trim(),
    nameAr = process.env.HALL_BOOTSTRAP_VENUE_NAME_AR?.trim();
  if (
    !email ||
    !/^\S+@\S+\.\S+$/.test(email) ||
    email.length > 254 ||
    !password ||
    password.length < 20 ||
    !name ||
    !nameAr ||
    name.length > 100 ||
    nameAr.length > 100
  )
    throw new Error(
      "Provide bootstrap email, a unique password of at least 20 characters, and bilingual venue names through a temporary secret file",
    );
  if (
    process.env.NODE_ENV === "production" &&
    /\.(example|test|invalid)$/.test(email)
  )
    throw new Error("Production requires the real owner email");
  const db = accessDb(container),
    auth = container.resolve(Modules.AUTH),
    users = container.resolve(Modules.USER),
    link = container.resolve(ContainerRegistrationKeys.LINK),
    query = container.resolve(ContainerRegistrationKeys.QUERY);
  await db.transaction(async (trx) => {
    await trx.raw(
      "select pg_advisory_xact_lock(hashtext('hall:production-bootstrap'))",
    );
    const venueId = "hall_pilot";
    if (
      await trx("hall_venue")
        .whereNot({ id: venueId })
        .whereNull("deleted_at")
        .first()
    )
      throw new Error(
        "This installation already contains another venue; use its administrator workflow",
      );
    let [user] = await users.listUsers({ email });
    if (!user) {
      let identity = await auth.register("emailpass", {
        body: { email, password },
      });
      if (!identity.success)
        identity = await auth.authenticate("emailpass", {
          body: { email, password },
        });
      if (
        !identity.success ||
        !identity.authIdentity ||
        identity.authIdentity.app_metadata?.user_id
      )
        throw new Error("Bootstrap identity requires manual review");
      user = await users.createUsers({
        email,
        first_name: "Venue",
        last_name: "Owner",
      });
      await auth.updateAuthIdentities({
        id: identity.authIdentity.id,
        app_metadata: {
          ...identity.authIdentity.app_metadata,
          user_id: user.id,
        },
      });
    } else {
      const verified = await auth.authenticate("emailpass", {
        body: { email, password },
      });
      if (
        !verified.success ||
        verified.authIdentity?.app_metadata?.user_id !== user.id
      )
        throw new Error("Existing bootstrap identity could not be verified");
    }
    const {
      data: [current],
    } = await query.graph({
      entity: "user",
      fields: ["id", "rbac_roles.id"],
      filters: { id: user.id },
    });
    if (!current.rbac_roles?.some((r) => r?.id === "role_super_admin"))
      await link.create({
        [Modules.USER]: { user_id: user.id },
        [Modules.RBAC]: { rbac_role_id: "role_super_admin" },
      });
    await trx("hall_venue")
      .insert({ id: venueId, name, active: true })
      .onConflict("id")
      .ignore();
    if (!(await trx("hall_venue_profile").where({ venue_id: venueId }).first()))
      await trx("hall_venue_profile").insert({
        id: "hvp_pilot",
        venue_id: venueId,
        name_ar: nameAr,
        support_email: email,
        ordering_open: false,
      });
    if (
      !(await trx("hall_assignment")
        .where({
          actor_type: "user",
          actor_id: user.id,
          role: "platform_admin",
        })
        .whereNull("deleted_at")
        .first())
    ) {
      await trx("hall_assignment").insert({
        id: `has_${randomUUID()}`,
        actor_type: "user",
        actor_id: user.id,
        role: "platform_admin",
        created_by: "deployment-bootstrap",
      });
      await trx("hall_access_audit").insert({
        id: `haa_${randomUUID()}`,
        actor_id: "deployment-bootstrap",
        action: "platform.provisioned",
        target_id: user.id,
        venue_id: venueId,
        reason: "Initial deployment administrator and closed venue",
        detail: JSON.stringify({ mfa_required: true }),
      });
    }
  });
  container
    .resolve("logger")
    .info(
      "Pilot administrator provisioned. Enroll MFA at /staff before administration. Remove bootstrap secrets from the deployment file. Ordering remains closed.",
    );
}
