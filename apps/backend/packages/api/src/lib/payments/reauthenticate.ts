import type { MedusaContainer } from "@medusajs/framework/types";
import { Modules } from "@medusajs/framework/utils";
import { unauthenticated, credentialStamp } from "../staff-session";
export async function reauthenticatePaymentAdmin(
  container: MedusaContainer,
  identityId: string,
  password: string,
) {
  const auth = container.resolve(Modules.AUTH),
    [provider] = await auth.listProviderIdentities({
      auth_identity_id: identityId,
      provider: "emailpass",
    });
  if (!provider?.entity_id) throw unauthenticated();
  const before = await credentialStamp(container, identityId),
    r = await auth.authenticate("emailpass", {
      body: { email: provider.entity_id, password },
    });
  if (
    !r.success ||
    r.authIdentity?.id !== identityId ||
    before !== (await credentialStamp(container, identityId))
  )
    throw unauthenticated();
}
