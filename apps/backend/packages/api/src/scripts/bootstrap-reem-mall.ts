import type { ExecArgs } from "@medusajs/framework/types";
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils";
import {
  approveSellerWorkflow,
  createSellerAccountWorkflow,
} from "@mercurjs/core/workflows";
import { randomBytes, createHash } from "node:crypto";
import {
  readFileSync,
  writeFileSync,
  mkdirSync,
  existsSync,
  chmodSync,
} from "node:fs";
import { resolve } from "node:path";
import { HALL_ACCESS } from "../modules/hall-access";
import HallAccessService from "../modules/hall-access/service";
import { HALL_MENU } from "../modules/hall-menu";
import HallMenuService from "../modules/hall-menu/service";
import { HALL_OPERATIONS } from "../modules/hall-operations";
import HallOperationsService from "../modules/hall-operations/service";

type Catalog = {
  venueId: string;
  name: string;
  address: string;
  researchedAt: string;
  restaurants: {
    slug: string;
    name: string;
    cuisine: string;
    sourceUrl: string;
    sourceBranch: string;
    items: { category: string; name: string; priceFils: number | null }[];
  }[];
};

/** Additive and restartable. Never resets vendor edits or existing credentials. */
export default async function bootstrapReemMall(args: ExecArgs) {
  return bootstrapResearchHall(args, {
    slug: "reem-mall",
    prefix: "reem",
    venueId: "hall_reem_mall",
    count: 43,
    nameAr: "ريم مول — نسخة تجريبية",
  });
}

export async function bootstrapResearchHall(
  { container }: ExecArgs,
  config: {
    slug: string;
    prefix: string;
    venueId: string;
    count: number;
    nameAr: string;
  },
) {
  const database = new URL(process.env.DATABASE_URL!);
  if (
    process.env.NODE_ENV === "production" ||
    !["localhost", "127.0.0.1"].includes(database.hostname) ||
    database.port !== "25432"
  )
    throw new Error(
      "Research hall bootstrap only accepts the isolated local development database",
    );
  const root = resolve(process.cwd(), "../../../..");
  const catalog: Catalog = JSON.parse(
    readFileSync(resolve(root, `data/${config.slug}.json`), "utf8"),
  );
  if (
    catalog.venueId !== config.venueId ||
    catalog.restaurants.length !== config.count ||
    new Set(catalog.restaurants.map((r) => r.slug)).size !== config.count ||
    catalog.restaurants.some((r) => !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(r.slug))
  )
    throw new Error("Invalid research hall manifest");
  for (const r of catalog.restaurants)
    for (const item of r.items)
      if (
        item.priceFils !== null &&
        (!Number.isSafeInteger(item.priceFils) || item.priceFils <= 0)
      )
        throw new Error(`Invalid price: ${r.slug}`);
  const secretsDir = resolve(root, ".hall-secrets");
  mkdirSync(secretsDir, { recursive: true, mode: 0o700 });
  const credentialsPath = resolve(secretsDir, `${config.slug}-accounts.json`);
  if (!existsSync(credentialsPath))
    writeFileSync(
      credentialsPath,
      JSON.stringify(
        catalog.restaurants.map((r) => ({
          restaurant: r.name,
          email: `${r.slug}@${config.slug}.hall.example`,
          password: randomBytes(24).toString("base64url"),
        })),
        null,
        2,
      ),
      { mode: 0o600, flag: "wx" },
    );
  chmodSync(credentialsPath, 0o600);
  const credentials: { restaurant: string; email: string; password: string }[] =
    JSON.parse(readFileSync(credentialsPath, "utf8"));
  const auth = container.resolve(Modules.AUTH);
  const query = container.resolve(ContainerRegistrationKeys.QUERY);
  const access = container.resolve<HallAccessService>(HALL_ACCESS);
  const menus = container.resolve<HallMenuService>(HALL_MENU);
  const operations = container.resolve<HallOperationsService>(HALL_OPERATIONS);
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER);
  const venue_id = catalog.venueId;
  if (!(await access.listHallVenues({ id: venue_id })).length)
    await access.createHallVenues({
      id: venue_id,
      name: `${catalog.name} — demo`,
    });
  if (!(await operations.listHallVenueProfiles({ venue_id })).length)
    await operations.createHallVenueProfiles({
      venue_id,
      name_ar: config.nameAr,
      address: catalog.address,
      ordering_open: false,
      closure_message:
        "Demo catalog. Restaurant verification required before ordering.",
    });
  const [profile] = await operations.listHallVenueProfiles({ venue_id });
  if (profile.ordering_open)
    throw new Error(
      "Refusing to import researched menus into an ordering-enabled hall",
    );

  for (const restaurant of catalog.restaurants) {
    const email = `${restaurant.slug}@${config.slug}.hall.example`;
    const credential = credentials.find((c) => c.email === email);
    if (!credential)
      throw new Error(
        `Credential absent for ${restaurant.slug}; no passwords were changed`,
      );
    const [provider] = await auth.listProviderIdentities({
      provider: "emailpass",
      entity_id: email,
    });
    const identity = provider
      ? await auth.authenticate("emailpass", { body: credential })
      : await auth.register("emailpass", {
          body: { email, password: credential.password },
        });
    if (!identity.success || !identity.authIdentity)
      throw new Error(`Credential verification failed: ${restaurant.slug}`);
    const {
      data: [existing],
    } = await query.graph({
      entity: "seller",
      fields: ["id", "status"],
      filters: { email },
    });
    let seller: { id: string; status: string } | undefined = existing;
    if (!seller) {
      const { result } = await createSellerAccountWorkflow(container).run({
        input: {
          auth_identity_id: identity.authIdentity.id,
          member_email: email,
          first_name: restaurant.name,
          last_name: "Demo vendor",
          seller: {
            name:
              config.prefix === "reem"
                ? restaurant.name
                : `${restaurant.name} — ${catalog.name}`,
            email,
            currency_code: "aed",
            description: `Independent demo. Menu source: ${restaurant.sourceUrl} (${restaurant.sourceBranch}).`,
          },
        },
      });
      seller = result;
    }
    if (seller.status === "pending_approval")
      await approveSellerWorkflow(container).run({
        input: { seller_id: seller.id },
      });
    const {
      data: [member],
    } = await query.graph({
      entity: "member",
      fields: ["id"],
      filters: { email },
    });
    if (!member) throw new Error(`No member for ${restaurant.slug}`);
    let [vendor] = await access.listHallVendors({ seller_id: seller.id });
    if (vendor && vendor.venue_id !== venue_id)
      throw new Error(`Seller belongs to a different hall: ${restaurant.slug}`);
    if (!vendor)
      vendor = await access.createHallVendors({
        id: `hv_${config.prefix}_${restaurant.slug}`,
        venue_id,
        seller_id: seller.id,
      });
    if (
      !(
        await access.listHallAssignments({
          actor_type: "member",
          actor_id: member.id,
          vendor_id: vendor.id,
          role: "vendor_admin",
        })
      ).length
    )
      await access.createHallAssignments({
        actor_type: "member",
        actor_id: member.id,
        role: "vendor_admin",
        venue_id,
        vendor_id: vendor.id,
        created_by: `${config.prefix}-demo-bootstrap`,
      });
    if (!(await menus.listHallVendorMenus({ vendor_id: vendor.id })).length)
      await menus.createHallVendorMenus({
        vendor_id: vendor.id,
        venue_id,
        name: restaurant.name,
        name_ar: restaurant.name,
        cuisine: restaurant.cuisine,
        closed: true,
        description: `Demo menu selection researched ${catalog.researchedAt}. ${restaurant.sourceBranch}. Source: ${restaurant.sourceUrl}`,
      });
    for (const item of restaurant.items) {
      // Keep unknown prices as nullable review entries, never zero-price products.
      if (item.priceFils === null) {
        const id = `hmi_${createHash("sha256").update(`${vendor.id}:${item.category}:${item.name}`).digest("hex").slice(0, 32)}`;
        if (!(await menus.listHallMenuImports({ id })).length)
          await menus.createHallMenuImports({ id, venue_id, vendor_id: vendor.id, name: item.name,
            category: item.category, source_url: restaurant.sourceUrl, source_branch: restaurant.sourceBranch, price_fils: null });
        continue;
      }
      const category_id = `hfc_${config.prefix}_${createHash("sha256").update(`${restaurant.slug}:${item.category}`).digest("hex").slice(0, 24)}`;
      if (!(await menus.listHallFoodCategories({ id: category_id })).length)
        await menus.createHallFoodCategories({
          id: category_id,
          vendor_id: vendor.id,
          name: item.category,
          name_ar: item.category,
        });
      const id = `hfi_${config.prefix}_${createHash("sha256").update(`${restaurant.slug}:${item.category}:${item.name}`).digest("hex").slice(0, 24)}`;
      if (!(await menus.listHallFoodItems({ id })).length)
        await menus.createHallFoodItems({
          id,
          vendor_id: vendor.id,
          category_id,
          name: item.name,
          name_ar: item.name,
          price_fils: item.priceFils,
          available: false,
          description: `Reference price, not confirmed for ordering. ${restaurant.sourceBranch}. ${restaurant.sourceUrl}`,
        });
    }
    logger.info(`${catalog.name} vendor ready: ${restaurant.slug}`);
  }
  logger.info(
    `${catalog.restaurants.length} vendor accounts ready. Credentials: ${credentialsPath}. Demo ordering remains closed.`,
  );
}
