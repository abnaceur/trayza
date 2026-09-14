import test from "node:test";
import assert from "node:assert/strict";
import {
  canAccess,
  canAssign,
  type Principal,
  type Assignment,
} from "./access.ts";
const role = (
  role: Assignment["role"],
  venueId: string | null = "venue-a",
  vendorId: string | null = null,
  expiresAt: number | null = null,
): Principal => ({
  id: "staff-1",
  active: true,
  mfaVerified: false,
  assignments: [{ role, venueId, vendorId, expiresAt }],
});
test("restaurant owners can set up only their own payment account, never activate mall payments", () => {
  const owner = role("vendor_admin", "venue-a", "vendor-a");
  assert.equal(canAccess(owner, "payments.setup", {venueId:"venue-a", vendorId:"vendor-a"}), true);
  for (const scope of [{venueId:"venue-a",vendorId:"vendor-b"},{venueId:"venue-b",vendorId:"vendor-a"},{venueId:"venue-a",vendorId:null}])
    assert.equal(canAccess(owner,"payments.setup",scope),false);
  assert.equal(canAccess(owner,"payments.configure",{venueId:"venue-a",vendorId:"vendor-a"}),false);
});
test("kitchen staff can operate only their kitchen and cannot read finances or change menus", () => {
  const kitchen = role("kitchen_operator", "venue-a", "vendor-a");
  assert.equal(
    canAccess(kitchen, "kitchen.update", {
      venueId: "venue-a",
      vendorId: "vendor-a",
    }),
    true,
  );
  for (const permission of [
    "menu.manage",
    "settlement.read",
    "payments.configure",
    "refund.process",
    "staff.manage",
  ] as const)
    assert.equal(
      canAccess(kitchen, permission, {
        venueId: "venue-a",
        vendorId: "vendor-a",
      }),
      false,
    );
  assert.equal(
    canAccess(kitchen, "kitchen.update", {
      venueId: "venue-a",
      vendorId: "vendor-b",
    }),
    false,
  );
  assert.equal(
    canAccess(kitchen, "kitchen.update", {
      venueId: "venue-b",
      vendorId: "vendor-a",
    }),
    false,
  );
  assert.equal(
    canAccess({ ...kitchen, active: false }, "kitchen.update", {
      venueId: "venue-a",
      vendorId: "vendor-a",
    }),
    false,
  );
});
test("venue authority never crosses venue boundaries and runners have no finance access", () => {
  const admin = role("venue_admin");
  assert.equal(
    canAccess(admin, "refund.process", {
      venueId: "venue-a",
      vendorId: "vendor-b",
    }),
    true,
  );
  assert.equal(
    canAccess(admin, "refund.process", {
      venueId: "venue-b",
      vendorId: "vendor-b",
    }),
    false,
  );
  const runner = role("floor_runner");
  assert.equal(
    canAccess(runner, "fulfillment.claim", {
      venueId: "venue-a",
      vendorId: "vendor-b",
    }),
    true,
  );
  assert.equal(
    canAccess(runner, "orders.read", { venueId: "venue-a", vendorId: null }),
    false,
  );
  assert.equal(
    canAccess(null, "menu.manage", { venueId: "venue-a", vendorId: null }),
    false,
  );
});
test("privileged platform scope requires MFA and auditor scope must expire", () => {
  const platform = role("platform_admin", null, null);
  assert.equal(
    canAccess(platform, "platform.manage", { venueId: null, vendorId: null }),
    false,
  );
  assert.equal(
    canAccess({ ...platform, mfaVerified: true }, "platform.manage", {
      venueId: null,
      vendorId: null,
    }),
    true,
  );
  assert.equal(
    canAccess(
      role("support_auditor"),
      "audit.read",
      { venueId: "venue-a", vendorId: null },
      100,
    ),
    false,
  );
  assert.equal(
    canAccess(
      role("support_auditor", "venue-a", null, 200),
      "audit.read",
      { venueId: "venue-a", vendorId: null },
      100,
    ),
    true,
  );
  assert.equal(
    canAccess(
      role("support_auditor", "venue-a", null, 200),
      "audit.read",
      { venueId: "venue-a", vendorId: null },
      200,
    ),
    false,
  );
  assert.equal(
    canAccess(
      role("support_auditor", "venue-a", null, 200),
      "orders.correct",
      { venueId: "venue-a", vendorId: null },
      100,
    ),
    false,
  );
});
test("staff invitations cannot elevate or widen the inviter authority", () => {
  const vendor = role("vendor_admin", "venue-a", "vendor-a");
  const target: Assignment = {
    role: "kitchen_operator",
    venueId: "venue-a",
    vendorId: "vendor-a",
    expiresAt: null,
  };
  assert.equal(canAssign(vendor, target), true);
  assert.equal(canAssign(vendor, { ...target, vendorId: "vendor-b" }), false);
  assert.equal(
    canAssign(vendor, { ...target, role: "venue_admin", vendorId: null }),
    false,
  );
  assert.equal(
    canAssign(role("venue_admin"), {
      role: "platform_admin",
      venueId: null,
      vendorId: null,
      expiresAt: null,
    }),
    false,
  );
  assert.equal(
    canAssign(role("venue_admin"), { ...target, venueId: "venue-b" }),
    false,
  );
  assert.equal(
    canAssign(role("venue_admin"), {
      ...target,
      role: "support_auditor",
      vendorId: null,
    }),
    false,
  );
  assert.equal(
    canAssign(
      role("venue_admin"),
      { ...target, role: "support_auditor", vendorId: null, expiresAt: 200 },
      100,
    ),
    true,
  );
});

test("temporary administrators cannot create access that outlives their assignment", () => {
  const temp = role("venue_admin", "venue-a", null, 200);
  assert.equal(
    canAssign(
      temp,
      {
        role: "floor_runner",
        venueId: "venue-a",
        vendorId: null,
        expiresAt: null,
      },
      100,
    ),
    false,
  );
  assert.equal(
    canAssign(
      temp,
      {
        role: "floor_runner",
        venueId: "venue-a",
        vendorId: null,
        expiresAt: 201,
      },
      100,
    ),
    false,
  );
  assert.equal(
    canAssign(
      temp,
      {
        role: "floor_runner",
        venueId: "venue-a",
        vendorId: null,
        expiresAt: 200,
      },
      100,
    ),
    true,
  );
});
