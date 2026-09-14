import { createHash, randomBytes, randomUUID } from "node:crypto";
import {
  createStep,
  StepResponse,
  createWorkflow,
  WorkflowResponse,
} from "@medusajs/framework/workflows-sdk";
import { Modules, MedusaError } from "@medusajs/framework/utils";
import { accessDb, credentialStamp } from "../lib/staff-session";
import { assignment, loadPrincipal, forbidden } from "../lib/staff-access";
import { canAssign } from "../modules/hall-access/policy";
import { encryptMail, staffOrigin } from "../lib/staff-mail";
import type { Knex } from "knex";

export const hashToken = (value: string) =>
  createHash("sha256").update(value).digest("hex");
const invalid = () =>
  new MedusaError(MedusaError.Types.INVALID_DATA, "LINK_INVALID_OR_EXPIRED");
async function audit(
  trx: Knex.Transaction,
  actorId: string,
  action: string,
  target: any,
  reason: string,
) {
  await trx("hall_access_audit").insert({
    id: `haa_${randomUUID()}`,
    actor_id: actorId,
    action,
    target_id: target.id,
    venue_id: target.venue_id || null,
    vendor_id: target.vendor_id || null,
    reason,
    detail: JSON.stringify({ role: target.role || null }),
  });
}
type Issue = {
  kind: "invite" | "reset";
  email: string;
  actorType: string;
  actorId: string;
  mfaVerified: boolean;
  identityId?: string;
  reason: string;
  role?: string;
  venue_id?: string | null;
  vendor_id?: string | null;
  expires_at?: string | null;
};
const issue = createStep(
  "hall-issue-access-link",
  async (input: Issue, { container }) => {
    const auth = container.resolve(Modules.AUTH);
    const db = accessDb(container);
    const result = await db.transaction(async (trx) => {
      await trx.raw("select pg_advisory_xact_lock(hashtextextended(?, 0))", [
        "hall-staff-assignments",
      ]);
      let authId: string | null = null,
        stamp: string | null = null;
      if (input.kind === "invite") {
        authId = input.identityId || null;
        const principal = await loadPrincipal(
          container,
          input.actorType,
          input.actorId,
          input.mfaVerified,
        );
        if (
          !canAssign(
            principal,
            assignment({
              role: input.role,
              venue_id: input.venue_id,
              vendor_id: input.vendor_id,
              expires_at: input.expires_at,
            }),
          )
        )
          throw forbidden();
        if (
          input.venue_id &&
          !(await trx("hall_venue")
            .where({ id: input.venue_id, active: true })
            .whereNull("deleted_at")
            .first())
        )
          throw forbidden();
        if (
          input.vendor_id &&
          !(await trx("hall_vendor")
            .where({
              id: input.vendor_id,
              venue_id: input.venue_id,
              active: true,
            })
            .whereNull("deleted_at")
            .first())
        )
          throw forbidden();
      } else {
        const [provider] = await auth.listProviderIdentities({
          provider: "emailpass",
          entity_id: input.email,
        });
        if (!provider?.auth_identity_id) return { accepted: true };
        const identity = await auth.retrieveAuthIdentity(
          provider.auth_identity_id,
        );
        if (!identity.app_metadata?.[`${input.actorType}_id`])
          return { accepted: true };
        authId = provider.auth_identity_id;
        stamp = await credentialStamp(container, provider.auth_identity_id);
        await trx("hall_access_token")
          .where({
            kind: "reset",
            email: input.email,
            actor_type: input.actorType,
          })
          .whereNull("used_at")
          .update({ used_at: new Date() });
      }
      const token = randomBytes(32).toString("base64url");
      const row = {
        id: `hat_${randomUUID()}`,
        kind: input.kind,
        email: input.email,
        token_hash: hashToken(token),
        actor_type: input.kind === "invite" ? "user" : input.actorType,
        auth_identity_id: authId,
        credential_stamp: stamp,
        role: input.role || null,
        venue_id: input.venue_id || null,
        vendor_id: input.vendor_id || null,
        assignment_expires_at: input.expires_at || null,
        expires_at: new Date(
          Date.now() + (input.kind === "invite" ? 24 * 60 : 15) * 60_000,
        ),
        created_by: input.actorId,
        creator_type: input.actorType,
        creator_mfa: input.mfaVerified,
      };
      await trx("hall_access_token").insert(row);
      // Fragments keep the bearer link out of HTTP request paths and access logs.
      const url = `${staffOrigin()}/staff#${input.kind}=${token}`;
      await trx("hall_access_mail").insert({
        id: `ham_${randomUUID()}`,
        token_id: row.id,
        encrypted_payload: encryptMail({
          kind: input.kind,
          email: input.email,
          url,
        }),
        next_attempt_at: new Date(),
      });
      await audit(
        trx,
        input.actorId,
        `staff.${input.kind}.issued`,
        row,
        input.reason,
      );
      return input.kind === "invite"
        ? { accepted: true, id: row.id, delivery: "pending" }
        : { accepted: true };
    });
    return new StepResponse(result);
  },
);
export const issueStaffLink = createWorkflow(
  "hall-issue-staff-link",
  function (input: Issue) {
    return new WorkflowResponse(issue(input));
  },
);

type Consume = {
  kind: "invite" | "reset";
  token: string;
  password: string;
  firstName?: string;
};
const consume = createStep(
  "hall-consume-access-link",
  async (input: Consume, { container }) => {
    const auth = container.resolve(Modules.AUTH),
      users = container.resolve(Modules.USER),
      db = accessDb(container);
    const result = await db.transaction(async (trx) => {
      await trx.raw("select pg_advisory_xact_lock(hashtextextended(?, 0))", [
        "hall-staff-assignments",
      ]);
      const row = await trx("hall_access_token")
        .where({ token_hash: hashToken(input.token), kind: input.kind })
        .whereNull("deleted_at")
        .forUpdate()
        .first();
      if (
        !row ||
        row.used_at ||
        new Date(row.expires_at).getTime() <= Date.now()
      )
        throw invalid();
      await trx.raw("select pg_advisory_xact_lock(hashtextextended(?, 0))", [
        `hall-credential:${row.email}`,
      ]);
      if (input.kind === "reset") {
        if (
          row.credential_stamp !==
          (await credentialStamp(container, row.auth_identity_id))
        )
          throw invalid();
        const updated = await auth.updateProvider("emailpass", {
          entity_id: row.email,
          password: input.password,
        });
        if (!updated.success) throw invalid();
        // Even if the following transaction fails, the changed credential stamp makes
        // every old session and reset link unusable; credentials are never rolled back.
        await trx("hall_session")
          .where({ auth_identity_id: row.auth_identity_id })
          .whereNull("revoked_at")
          .update({ revoked_at: new Date(), updated_at: new Date() });
        await audit(
          trx,
          row.auth_identity_id,
          "staff.password.reset",
          row,
          "Email recovery link consumed",
        );
      } else {
        const target = assignment({
          ...row,
          expires_at: row.assignment_expires_at,
        });
        const principal = await loadPrincipal(
          container,
          row.creator_type,
          row.created_by,
          row.creator_mfa,
        );
        if (!canAssign(principal, target)) throw invalid();
        if (
          row.creator_mfa &&
          (!row.auth_identity_id ||
            !(
              await auth.listAuthMfa({
                auth_identity_id: row.auth_identity_id,
                status: "enabled",
              })
            ).length)
        )
          throw invalid();
        if (
          row.venue_id &&
          !(await trx("hall_venue")
            .where({ id: row.venue_id, active: true })
            .whereNull("deleted_at")
            .first())
        )
          throw invalid();
        if (
          row.vendor_id &&
          !(await trx("hall_vendor")
            .where({ id: row.vendor_id, venue_id: row.venue_id, active: true })
            .whereNull("deleted_at")
            .first())
        )
          throw invalid();
        const [provider] = await auth.listProviderIdentities({
          provider: "emailpass",
          entity_id: row.email,
        });
        let identity: any;
        if (provider) {
          // An invitation never resets an existing person's password or bypasses MFA.
          // It changes an approved assignment; subsequent sign-in still requires MFA.
          const checked = await auth.authenticate("emailpass", {
            body: { email: row.email, password: input.password },
          });
          if (!checked.success || !checked.authIdentity) throw invalid();
          identity = checked.authIdentity;
        } else {
          const registered = await auth.register("emailpass", {
            body: { email: row.email, password: input.password },
          });
          if (!registered.success || !registered.authIdentity) throw invalid();
          identity = registered.authIdentity;
        }
        let [user] = await users.listUsers({ email: row.email });
        if (!user)
          user = await users.createUsers({
            email: row.email,
            first_name: input.firstName || "",
          });
        if (
          identity.app_metadata?.user_id &&
          identity.app_metadata.user_id !== user.id
        )
          throw invalid();
        await auth.updateAuthIdentities({
          id: identity.id,
          app_metadata: { ...identity.app_metadata, user_id: user.id },
        });
        const existing = await trx("hall_assignment")
          .where({
            actor_type: "user",
            actor_id: user.id,
            role: row.role,
            venue_id: row.venue_id,
            vendor_id: row.vendor_id,
          })
          .whereNull("revoked_at")
          .whereNull("deleted_at")
          .first();
        if (!existing)
          await trx("hall_assignment").insert({
            id: `ha_${randomUUID()}`,
            actor_type: "user",
            actor_id: user.id,
            role: row.role,
            venue_id: row.venue_id,
            vendor_id: row.vendor_id,
            expires_at: row.assignment_expires_at,
            created_by: row.created_by,
          });
        await trx("hall_session")
          .where({ auth_identity_id: identity.id })
          .whereNull("revoked_at")
          .update({ revoked_at: new Date(), updated_at: new Date() });
        await audit(
          trx,
          user.id,
          "staff.invite.accepted",
          row,
          "Email invitation accepted",
        );
      }
      await trx("hall_access_token")
        .where({ id: row.id })
        .update({ used_at: new Date(), updated_at: new Date() });
      await trx("hall_access_mail")
        .where({ token_id: row.id })
        .update({ encrypted_payload: null });
      return { success: true, actor: row.actor_type };
    });
    return new StepResponse(result);
  },
);
export const consumeStaffLink = createWorkflow(
  { name: "hall-consume-staff-link", store: false },
  function (input: Consume) {
    return new WorkflowResponse(consume(input));
  },
);
