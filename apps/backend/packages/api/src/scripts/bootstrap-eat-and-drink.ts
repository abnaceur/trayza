import type { ExecArgs } from "@medusajs/framework/types";
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils";
import {
  approveSellerWorkflow,
  createSellerAccountWorkflow,
} from "@mercurjs/core/workflows";
import { createHash, randomBytes } from "node:crypto";
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { resolve } from "node:path";
import { HALL_ACCESS } from "../modules/hall-access";
import type HallAccessService from "../modules/hall-access/service";
import { HALL_MENU } from "../modules/hall-menu";
import type HallMenuService from "../modules/hall-menu/service";
import { HALL_OPERATIONS } from "../modules/hall-operations";
import type HallOperationsService from "../modules/hall-operations/service";
import { HALL_PAYMENTS } from "../modules/hall-payments";
import type HallPaymentsService from "../modules/hall-payments/service";
import { assetDirectory } from "../lib/menu-assets";
import { defaultPaymentSettings } from "../lib/payments/schema";
import { itemSchema } from "../lib/menu-schema";

type Option = { id: string; name: string; priceFils: number | null };
type MenuItem = {
  number: number;
  id: string;
  page: number;
  categoryId: string;
  name: string;
  nameAr: string;
  options: Option[];
  image: string | null;
  originalImage?: string;
  previousImage?: string;
  reviewRequired: string[];
  description: string;
  descriptionAr: string;
  addons?: { name: string; nameAr: string; priceFils: number }[];
  preparations?: string[];
  packingNote?: string;
};
type Catalog = {
  venueId: string;
  vendorId: string;
  name: string;
  nameAr: string;
  address: string;
  addressAr: string;
  website: string;
  mapUrl: string;
  phoneNumbers: string[];
  contactSource: string;
  sourcePdf: string;
  sourceSha256: string;
  tableCount: number;
  logo: string;
  categories: { id: string; name: string; nameAr: string; position: number }[];
  items: MenuItem[];
  assets: {
    id: string;
    storageKey: string;
    sha256: string;
    bytes: number;
    width: number;
    height: number;
  }[];
};
const json = (value: unknown) => value as Record<string, unknown>;

/** Restartable onboarding. Production is explicitly selected, closed, and never enables mock payments. */
export default async function bootstrapEatAndDrink({ container }: ExecArgs) {
  const production =
    process.env.HALL_EAT_PRODUCTION_ORIGIN === "https://app.trayza.tech";
  const ownerEmail = process.env.HALL_EAT_OWNER_EMAIL?.trim().toLowerCase();
  if (
    production &&
    (process.env.NODE_ENV !== "production" ||
      process.env.HALL_ENABLE_MOCK !== "false" ||
      process.env.HALL_WEB_ORIGIN !== "https://app.trayza.tech" ||
      !ownerEmail ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ownerEmail) ||
      /\.(example|test|invalid)$/.test(ownerEmail) ||
      process.env.HALL_EAT_SOURCE_ROOT !== "/onboarding")
  )
    throw new Error(
      "Production onboarding requires Trayza production, a real owner email, and the verified /onboarding source bundle.",
    );
  const database = new URL(process.env.DATABASE_URL || "postgres://invalid");
  if (
    !production &&
    (process.env.NODE_ENV !== "development" ||
      process.env.HALL_ENABLE_MOCK !== "true" ||
      !["localhost", "127.0.0.1"].includes(database.hostname) ||
      database.port !== "25432")
  )
    throw new Error(
      "Eat & Drink onboarding requires the isolated local development database and explicit mock payments.",
    );
  if (
    production &&
    (database.hostname !== "postgres" || database.pathname !== "/hall")
  )
    throw new Error("Unexpected production database");
  const root = production
    ? "/onboarding"
    : resolve(process.cwd(), "../../../..");
  const source = resolve(root, "data/eat-and-drink");
  const catalog: Catalog = JSON.parse(
    readFileSync(resolve(source, "catalog.json"), "utf8"),
  );
  if (
    catalog.venueId !== "hall_eat_and_drink" ||
    catalog.vendorId !== "hv_eat_and_drink" ||
    catalog.tableCount !== 12 ||
    catalog.items.length !== 370 ||
    new Set(catalog.items.map((item) => item.number)).size !== 370
  )
    throw new Error("Invalid Eat & Drink manifest");
  if (
    createHash("sha256")
      .update(readFileSync(resolve(root, catalog.sourcePdf)))
      .digest("hex") !== catalog.sourceSha256
  )
    throw new Error(
      "Source PDF changed; review the transcription before importing.",
    );
  for (const asset of catalog.assets) {
    const bytes = readFileSync(resolve(source, "images", asset.storageKey));
    if (
      !/^[a-f0-9-]{36}\.webp$/.test(asset.storageKey) ||
      bytes.length !== asset.bytes ||
      createHash("sha256").update(bytes).digest("hex") !== asset.sha256
    )
      throw new Error(`Asset checksum mismatch: ${asset.id}`);
  }
  const access = container.resolve<HallAccessService>(HALL_ACCESS);
  const menus = container.resolve<HallMenuService>(HALL_MENU);
  const operations = container.resolve<HallOperationsService>(HALL_OPERATIONS);
  const payments = container.resolve<HallPaymentsService>(HALL_PAYMENTS);
  const auth = container.resolve(Modules.AUTH);
  const users = container.resolve(Modules.USER);
  const query = container.resolve(ContainerRegistrationKeys.QUERY);
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER);
  const venue_id = catalog.venueId;
  const vendor_id = catalog.vendorId;
  const directory = resolve(root, ".hall-secrets");
  if (production) {
    const existingUsers = await users.listUsers({});
    if (existingUsers.some((user) => user.email !== ownerEmail))
      throw new Error(
        "This initial-owner import requires an empty installation or only the designated owner. Use the existing administrator workflow otherwise.",
      );
  }
  const ownerCredential = {
    email: ownerEmail!,
    password: randomBytes(24).toString("base64url"),
  };
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const credentialsPath = resolve(directory, "eat-and-drink-accounts.json");
  if (!existsSync(credentialsPath))
    writeFileSync(
      credentialsPath,
      JSON.stringify(
        production
          ? { restaurant: ownerCredential, venue: ownerCredential }
          : {
              restaurant: {
                email: "eat-and-drink@hall.example",
                password: randomBytes(24).toString("base64url"),
              },
              venue: {
                email: "eat-and-drink.venue@hall.example",
                password: randomBytes(24).toString("base64url"),
              },
              kitchen: {
                email: "eat-and-drink.kitchen@hall.example",
                password: randomBytes(24).toString("base64url"),
              },
              runner: {
                email: "eat-and-drink.runner@hall.example",
                password: randomBytes(24).toString("base64url"),
              },
            },
        null,
        2,
      ),
      { mode: 0o600, flag: "wx" },
    );
  chmodSync(credentialsPath, 0o600);
  const credentials: Record<string, { email: string; password: string }> =
    JSON.parse(readFileSync(credentialsPath, "utf8"));
  if (
    production &&
    (credentials.restaurant.email !== ownerEmail ||
      credentials.venue.email !== ownerEmail)
  )
    throw new Error(
      "Stored owner credentials do not match the requested owner",
    );
  if (!(await access.listHallVenues({ id: venue_id })).length)
    await access.createHallVenues({ id: venue_id, name: catalog.name });
  if (!(await operations.listHallVenueProfiles({ venue_id })).length)
    await operations.createHallVenueProfiles({
      venue_id,
      name_ar: catalog.nameAr,
      address: catalog.address,
      address_ar: catalog.addressAr,
      accent_color: "#8c351c",
      price_tax_mode: "included",
      ordering_open: !production,
      closure_message: production
        ? "Online ordering is coming soon."
        : "Local platform testing — payments are simulated.",
      ...(production ? { support_email: ownerEmail } : {}),
      table_delivery: true,
      pickup: true,
    });
  const identityFor = async (credential: {
    email: string;
    password: string;
  }) => {
    const [provider] = await auth.listProviderIdentities({
      provider: "emailpass",
      entity_id: credential.email,
    });
    const result = provider
      ? await auth.authenticate("emailpass", { body: credential })
      : await auth.register("emailpass", { body: credential });
    if (!result.success || !result.authIdentity)
      throw new Error(`Account verification failed: ${credential.email}`);
    return result.authIdentity;
  };
  const identity = await identityFor(credentials.restaurant);
  const {
    data: [existing],
  } = await query.graph({
    entity: "seller",
    fields: ["id", "status"],
    filters: { email: credentials.restaurant.email },
  });
  let seller: { id: string; status: string } | undefined = existing;
  if (!seller) {
    const { result } = await createSellerAccountWorkflow(container).run({
      input: {
        auth_identity_id: identity.id,
        member_email: credentials.restaurant.email,
        first_name: "Eat & Drink",
        last_name: "Al Reem Island",
        seller: {
          name: catalog.name,
          email: credentials.restaurant.email,
          currency_code: "aed",
          website_url: catalog.website,
          description: `${catalog.address}. ${catalog.phoneNumbers.join(" / ")}. ${catalog.mapUrl}`,
          metadata: {
            address: catalog.address,
            phone_numbers: catalog.phoneNumbers,
            map_url: catalog.mapUrl,
            contact_source: catalog.contactSource,
            menu_source_sha256: catalog.sourceSha256,
            menu_source: catalog.sourcePdf,
            local_account: !production,
          },
        },
      },
    });
    seller = result;
  }
  // This is operator-requested onboarding. Seller activation exposes browsing;
  // separate menu review and payment gates still prevent production ordering.
  if (seller.status === "pending_approval")
    await approveSellerWorkflow(container).run({
      input: { seller_id: seller.id },
    });
  let [vendor] = await access.listHallVendors({ seller_id: seller.id });
  if (vendor && (vendor.id !== vendor_id || vendor.venue_id !== venue_id))
    throw new Error("Seller already belongs to another venue");
  if (!vendor)
    vendor = await access.createHallVendors({
      id: vendor_id,
      seller_id: seller.id,
      venue_id,
    });
  const {
    data: [member],
  } = await query.graph({
    entity: "member",
    fields: ["id"],
    filters: { email: credentials.restaurant.email },
  });
  if (!member) throw new Error("Restaurant account member missing");
  if (
    !(
      await access.listHallAssignments({
        actor_type: "member",
        actor_id: member.id,
        vendor_id,
        role: "vendor_admin",
      })
    ).length
  )
    await access.createHallAssignments({
      actor_type: "member",
      actor_id: member.id,
      vendor_id,
      venue_id,
      role: "vendor_admin",
      created_by: "eat-and-drink-onboarding",
    });
  for (const [key, role] of [
    ["venue", "venue_admin"],
    ["kitchen", "kitchen_operator"],
    ["runner", "floor_runner"],
  ] as const) {
    if (production && key !== "venue") continue;
    const credential = credentials[key];
    const staffIdentity = await identityFor(credential);
    let [user] = await users.listUsers({ email: credential.email });
    if (!user) {
      user = await users.createUsers({
        email: credential.email,
        first_name: "Eat & Drink",
        last_name: key,
      });
      await auth.updateAuthIdentities({
        id: staffIdentity.id,
        app_metadata: { ...staffIdentity.app_metadata, user_id: user.id },
      });
    }
    if (production) {
      const link = container.resolve(ContainerRegistrationKeys.LINK);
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
      if (
        !(
          await access.listHallAssignments({
            actor_type: "user",
            actor_id: user.id,
            role: "platform_admin",
          })
        ).length
      ) {
        await access.createHallAssignments({
          actor_type: "user",
          actor_id: user.id,
          role: "platform_admin",
          created_by: "eat-and-drink-production-onboarding",
        });
        await access.createHallAccessAudits({
          actor_id: "deployment-console",
          action: "platform.provisioned",
          target_id: user.id,
          venue_id,
          reason:
            "User-authorized initial Trayza owner; production ordering remains closed",
          detail: { mfa_required: true, source_sha256: catalog.sourceSha256 },
        });
      }
    }
    if (
      !(
        await access.listHallAssignments({
          actor_type: "user",
          actor_id: user.id,
          venue_id,
          role,
        })
      ).length
    )
      await access.createHallAssignments({
        actor_type: "user",
        actor_id: user.id,
        venue_id,
        vendor_id: role === "kitchen_operator" ? vendor_id : null,
        role,
        created_by: "eat-and-drink-onboarding",
      });
  }
  const assetIds = new Map(
    catalog.assets.map((asset) => [asset.storageKey, asset.id]),
  );
  mkdirSync(assetDirectory(), { recursive: true });
  for (const asset of catalog.assets) {
    copyFileSync(
      resolve(source, "images", asset.storageKey),
      resolve(assetDirectory(), asset.storageKey),
    );
    if (!(await menus.listHallFoodAssets({ id: asset.id })).length)
      await menus.createHallFoodAssets({
        id: asset.id,
        vendor_id,
        storage_key: asset.storageKey,
        content_hash: asset.sha256,
        bytes: asset.bytes,
        width: asset.width,
        height: asset.height,
        created_by: asset.id.startsWith("hfa_eat_restored_")
          ? "eat-and-drink-ai-restoration"
          : "eat-and-drink-pdf-extraction",
      });
  }
  const logo_id = assetIds.get(catalog.logo)!;
  if (!(await menus.listHallVendorMenus({ vendor_id })).length)
    await menus.createHallVendorMenus({
      vendor_id,
      venue_id,
      name: "Eat & Drink",
      name_ar: "كل واشرب",
      cuisine: "Arabic · Lebanese · Chinese · Indian · Juices · Sandwiches",
      cuisine_ar: "عربي · لبناني · صيني · هندي · عصائر · سندويتشات",
      description: `${catalog.address}. Tel: ${catalog.phoneNumbers.join(" / ")}. ${catalog.website} Pictures are illustrative; actual presentation may vary.`,
      description_ar: `${catalog.addressAr}. الصور للتوضيح وقد يختلف التقديم الفعلي.`,
      logo_id,
      appearance: {
        theme: "street",
        accent_color: "#8c351c",
        logo_id,
        cover_id: assetIds.get(catalog.items[0].image!),
      },
      closed: production,
      pickup_instructions: "Collect from the Eat & Drink counter",
      pickup_instructions_ar: "الاستلام من كاونتر كل واشرب",
    });
  const [menu] = await menus.listHallVendorMenus({ vendor_id });
  const firstImage = catalog.items[0];
  const appearance = menu.appearance as Record<string, unknown>;
  if (
    firstImage.originalImage &&
    appearance.cover_id === assetIds.get(firstImage.originalImage)
  )
    await menus.updateHallVendorMenus({
      id: menu.id,
      appearance: { ...appearance, cover_id: assetIds.get(firstImage.image!) },
    });
  const [profile] = await operations.listHallVenueProfiles({ venue_id });
  if (!profile.logo_asset_id || profile.logo_asset_id === "hfa_eat_logo")
    await operations.updateHallVenueProfiles({
      id: profile.id,
      logo_asset_id: logo_id,
    });
  if (menu.logo_id === "hfa_eat_logo")
    await menus.updateHallVendorMenus({
      id: menu.id,
      logo_id,
      appearance: {
        ...appearance,
        logo_id,
        cover_id:
          appearance.cover_id === assetIds.get(firstImage.originalImage || "")
            ? assetIds.get(firstImage.image!)
            : appearance.cover_id,
      },
    });
  for (const category of catalog.categories) {
    const [existingCategory] = await menus.listHallFoodCategories({
      id: category.id,
    });
    if (!existingCategory)
      await menus.createHallFoodCategories({
        id: category.id,
        vendor_id,
        name: category.name,
        name_ar: category.nameAr,
        position: category.position,
      });
    else if (existingCategory.name === "SANDWICHES — SIDES")
      await menus.updateHallFoodCategories({
        id: category.id,
        name: category.name,
        name_ar: category.nameAr,
      });
  }
  let priced = 0,
    pending = 0;
  for (const item of catalog.items) {
    const known = item.options.filter(
      (option): option is Option & { priceFils: number } =>
        option.priceFils !== null,
    );
    if (item.reviewRequired.length) {
      const importId = `hmi_eat_${String(item.number).padStart(3, "0")}`;
      if (!(await menus.listHallMenuImports({ id: importId })).length)
        await menus.createHallMenuImports({
          id: importId,
          vendor_id,
          venue_id,
          name: `${item.number}. ${item.name}`,
          category: catalog.categories.find(
            (category) => category.id === item.categoryId,
          )!.name,
          source_url: catalog.mapUrl,
          source_branch: `Supplied PDF, page ${item.page}. ${item.reviewRequired.join("; ")}`,
          price_fils: known.length === 1 ? known[0].priceFils : null,
        });
      pending++;
    }
    if (!known.length || item.name.startsWith("[")) continue;
    const base = Math.min(...known.map((option) => option.priceFils));
    const modifiers: Record<string, unknown>[] = [];
    if (item.options.length > 1)
      modifiers.push({
        id: "printed_option",
        name: "Menu option",
        name_ar: "خيار القائمة",
        min: 1,
        max: 1,
        options: item.options.map((option) => ({
          id: option.id,
          name: option.name,
          name_ar: option.name,
          price_fils: option.priceFils === null ? 0 : option.priceFils - base,
          available: option.priceFils !== null,
        })),
      });
    if (item.preparations)
      modifiers.push({
        id: "preparation",
        name: "Preparation",
        name_ar: "طريقة التحضير",
        min: 1,
        max: 1,
        options: item.preparations.map((name, i) => ({
          id: `preparation_${i}`,
          name,
          name_ar: name === "Gravy" ? "بالصلصة" : "جاف",
          price_fils: 0,
          available: true,
        })),
      });
    if (item.addons)
      modifiers.push({
        id: "addons",
        name: "Add on",
        name_ar: "إضافة",
        min: 0,
        max: 1,
        options: item.addons.map((addon, i) => ({
          id: `addon_${i}`,
          name: addon.name,
          name_ar: addon.nameAr,
          price_fils: addon.priceFils,
          available: true,
        })),
      });
    const record = {
      name: item.name,
      name_ar: item.nameAr,
      category_id: item.categoryId,
      price_fils: base,
      description: item.description,
      description_ar: item.descriptionAr,
      vat_bps: 500,
      price_includes_vat: true,
      image_id: item.image ? assetIds.get(item.image)! : null,
      modifiers,
      allergens: [],
      dietary: [],
      available: true,
      active: true,
      position: item.number,
    };
    const valid = itemSchema.parse(record);
    const [existingItem] = await menus.listHallFoodItems({ id: item.id });
    if (!existingItem)
      await menus.createHallFoodItems({
        ...valid,
        id: item.id,
        vendor_id,
        modifiers: json(modifiers),
        allergens: json([]),
        dietary: json([]),
      });
    else {
      const changes: { image_id?: string | null; description?: string } = {};
      const importedImages = [item.originalImage, item.previousImage]
        .filter(Boolean)
        .map((key) => assetIds.get(key!))
        .filter(Boolean);
      // Upgrade only our imported images; never replace a staff upload or removal.
      if (
        existingItem.image_id &&
        importedImages.includes(existingItem.image_id) &&
        valid.image_id !== existingItem.image_id
      )
        changes.image_id = valid.image_id;
      if (!existingItem.description && item.description)
        changes.description = item.description;
      if (Object.keys(changes).length)
        await menus.updateHallFoodItems({
          id: item.id,
          ...changes,
          version: existingItem.version + 1,
        });
    }
    priced++;
  }
  const zone_id = "zone_eat_dining";
  if (!(await operations.listHallSeatingZones({ id: zone_id })).length)
    await operations.createHallSeatingZones({
      id: zone_id,
      venue_id,
      name: "Dining room",
      name_ar: "صالة الطعام",
    });
  const tables: { table: string; token: string; path: string }[] = [];
  for (let n = 1; n <= 12; n++) {
    const table_id = `table_eat_${String(n).padStart(2, "0")}`;
    if (!(await operations.listHallTables({ id: table_id })).length)
      await operations.createHallTables({
        id: table_id,
        venue_id,
        zone_id,
        label: `Table ${String(n).padStart(2, "0")}`,
        label_ar: `طاولة ${n}`,
      });
    let [qr] = await operations.listHallQrCodes({ table_id, revoked_at: null });
    if (!qr)
      qr = await operations.createHallQrCodes({
        venue_id,
        table_id,
        token: randomBytes(32).toString("base64url"),
        created_by: "eat-and-drink-onboarding",
      });
    if (qr.expires_at && new Date(qr.expires_at) <= new Date())
      throw new Error(
        `Expired QR: ${table_id}; rotate through venue management`,
      );
    tables.push({
      table: `Table ${String(n).padStart(2, "0")}`,
      token: qr.token,
      path: `/q/${qr.token}`,
    });
  }
  if (
    !production &&
    !(await payments.listHallPaymentConfigurations({ venue_id })).length
  ) {
    const settings = defaultPaymentSettings();
    await payments.createHallPaymentConfigurations({
      venue_id,
      vendor_id,
      version: 1,
      provider: "mock",
      mode: "test",
      active: true,
      merchant_id: "eat-and-drink-local",
      settings: json({
        ...settings,
        merchant_of_record: "restaurant",
        settlement_mode: "restaurant",
        commission_bps: 0,
        commission_fixed_fils: 0,
        service_fee_fils: 0,
        merchant_legal_name: catalog.name,
        merchant_address: catalog.address,
        merchant_support_email: credentials.venue.email,
      }),
      created_by: "eat-and-drink-local-onboarding",
    });
  }
  writeFileSync(
    resolve(directory, "eat-and-drink-tables.json"),
    JSON.stringify(
      {
        venueId: venue_id,
        origin: production
          ? "https://app.trayza.tech"
          : "http://127.0.0.1:3100",
        tables,
      },
      null,
      2,
    ),
    { mode: 0o600 },
  );
  logger.info(
    `Eat & Drink imported ${production ? "to production with ordering closed" : "locally"}: ${priced} priced items, ${pending} source entries requiring review, 12 tables. Credentials: ${credentialsPath}. No live merchant configuration or menu approvals were fabricated.`,
  );
}
