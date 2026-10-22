import { useRef, useState } from "react";
import RestaurantAppearanceEditor, { type AppearanceProfile } from "../../../../restaurant-appearance";
import { panelMediaAssets, panelMediaUrl } from "../../../../panel-media-url";
declare const __BACKEND_URL__: string;
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import {
  Container,
  Heading,
  Text,
  Button,
  Input,
  Label,
  Badge,
  Select,
  toast,
} from "@medusajs/ui";
import { BookOpen } from "@medusajs/icons";
import type { RouteConfig } from "@mercurjs/dashboard-sdk";
import { client } from "../../lib/client";
import { panelWebUrl } from "../../../../panel-web-url";
import { PanelLanguageToggle, usePanelLocale } from "../../../../panel-locale";
import type {
  FoodItem,
  MenuCommand,
} from "../../../../../packages/api/src/lib/menu-schema";

export const config: RouteConfig = {
  label: "Food hall menu",
  icon: BookOpen,
  rank: 0,
};
type Vendor = { id: string; venue_id: string; name: string };
type Menu = {
  pagination: { total: number };
  assets: { id: string; url: string }[];
  profile: Extract<MenuCommand["command"], { type: "profile" }> & AppearanceProfile & {
    closed: boolean;
  };
  categories: { id: string; name: string }[];
  items: FoodItem[];
  tax_policy: { allowed_vat_bps: (0 | 500)[]; price_tax_mode: string };
};
const editableItem = (item: FoodItem): FoodItem => {
  const {
    id,
    version,
    category_id,
    name,
    name_ar,
    description,
    description_ar,
    price_fils,
    vat_bps,
    price_includes_vat,
    image_id,
    modifiers,
    allergens,
    dietary,
    available,
    active,
    position,
  } = item;
  return {
    id,
    version,
    category_id,
    name,
    name_ar,
    description,
    description_ar,
    price_fils,
    vat_bps,
    price_includes_vat,
    image_id,
    modifiers,
    allergens,
    dietary,
    available,
    active,
    position,
  };
};
const errorMessage = (error: unknown) => {
  const status = (error as { status?: number })?.status;
  if (status === 401)
    return "Your session expired or requires verification. Sign in again.";
  if (status === 403)
    return "You do not have permission to manage this restaurant.";
  if (status === 409)
    return "This menu changed. Refresh, then review your edits before saving again.";
  return "Could not save or load the menu. Check your connection and retry.";
};

export default function FoodMenuPage() {
  const { t, ar } = usePanelLocale();
  const queryClient = useQueryClient();
  const [vendorId, setVendorId] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<FoodItem | null>(null);
  const pending = useRef<{ body: string; key: string } | null>(null);
  const access = useQuery({
    queryKey: ["hall-menu-access"],
    queryFn: async () =>
      (await client.hall.staff.access.query()) as {
        vendors: Vendor[];
        assignments: { role: string; vendorId: string | null }[];
      },
    retry: false,
    staleTime: 0,
  });
  const vendors = (access.data?.vendors || []).filter((v) =>
    access.data?.assignments.some(
      (a) => a.role === "vendor_admin" && a.vendorId === v.id,
    ),
  );
  const vendor = vendors.find((v) => v.id === vendorId) || vendors[0];
  const scope = {
    vendor_id: vendor?.id || "",
    venue_id: vendor?.venue_id || "",
  };
  const menu = useQuery({
    queryKey: ["hall-menu", scope.vendor_id, scope.venue_id, page, search],
    queryFn: async () =>
      (await client.hall.operations.menu.query({ ...scope, ...{ limit: "24", offset: String((page - 1) * 24), q: search } })) as Menu,
    enabled: !!vendor,
    retry: false,
  });
  const save = useMutation({
    mutationFn: async (data: MenuCommand) =>
      client.hall.operations.menu.mutate(data),
    onSuccess: async () => {
      pending.current = null;
      setEditing(null);
      await queryClient.invalidateQueries({ queryKey: ["hall-menu"] });
      toast.success(t("Menu saved"));
    },
    onError: (error) => toast.error(t(errorMessage(error))),
  });
  const submit = (command: MenuCommand["command"], reason: string) => {
    const body = JSON.stringify({ ...scope, reason, command });
    if (pending.current?.body !== body)
      pending.current = { body, key: crypto.randomUUID() };
    save.mutate({ ...scope, key: pending.current.key, reason, command });
  };
  const data = menu.data;
  return (
    <div className="flex flex-col gap-4">
      <Container>
        <PanelLanguageToggle />
        {vendor && <a href={`${panelWebUrl(import.meta.env.VITE_HALL_WEB_URL)}/payments?venue_id=${encodeURIComponent(vendor.venue_id)}&vendor_id=${encodeURIComponent(vendor.id)}`} target="_blank" rel="noreferrer">{ar ? "إعداد دفع المطعم" : "Restaurant payment setup"}</a>}
        <Heading>{t("Food hall menu")}</Heading>
        <Text className="text-ui-fg-subtle">
          {" "}
          {t(
            "These are your restaurant’s food-hall items, separate from the marketplace Products catalog.",
          )}{" "}
        </Text>
        <Text className="text-ui-fg-subtle">
          {" "}
          {t(
            "Published customer menus now use these items and prices. Availability, kitchen hours and venue closure are checked again at checkout.",
          )}{" "}
        </Text>
        <a
          href={`${panelWebUrl(import.meta.env.VITE_HALL_WEB_URL)}/menu-management${vendor ? `?vendor_id=${encodeURIComponent(vendor.id)}` : ""}`}
          target="_blank"
          rel="noreferrer"
        >
          {" "}
          {t(
            "Advanced menu workspace: photos, modifiers, dietary information and scheduling",
          )}{" "}
        </a>
        {access.isPending && (
          <Text role="status">{t("Loading your restaurants…")}</Text>
        )}
        {(access.error || menu.error) && (
          <div role="alert">
            <Text>{t(errorMessage(access.error || menu.error))}</Text>
            <Button
              variant="secondary"
              onClick={() => {
                void access.refetch();
                void menu.refetch();
              }}
            >
              {" "}
              {t("Retry loading menu")}{" "}
            </Button>
          </div>
        )}
        {access.isSuccess && !vendors.length && (
          <Text>
            {" "}
            {t(
              "No food-hall menu management assignment is linked to your account. Ask the venue administrator to assign your restaurant.",
            )}{" "}
          </Text>
        )}
        {!!vendors.length && (
          <div className="mt-4">
            <Label htmlFor="hall-vendor">{t("Restaurant")}</Label>
            <Select
              value={vendor?.id}
              onValueChange={(id) => {
                setVendorId(id);
                setPage(1);
                setEditing(null);
              }}
            >
              <Select.Trigger id="hall-vendor" data-testid="hall-vendor">
                <Select.Value />
              </Select.Trigger>
              <Select.Content>
                {vendors.map((v) => (
                  <Select.Item key={v.id} value={v.id}>
                    {v.name}
                  </Select.Item>
                ))}
              </Select.Content>
            </Select>
          </div>
        )}
      </Container>
      {menu.isPending && !!vendor && (
        <Container>
          <Text role="status">{t("Loading menu items…")}</Text>
        </Container>
      )}
      {data && vendor && (
        <>
          <RestaurantAppearanceEditor key={`${vendor.id}-${data.profile.version}`} profile={data.profile} assets={panelMediaAssets(data.assets, __BACKEND_URL__, window.location.origin)} ar={ar}
            onSave={async (appearance, publish, image_rights) => {
              await save.mutateAsync({ ...scope, key: crypto.randomUUID(), reason: "Restaurant theme setup", command: { type: "appearance", version: data.profile.version, appearance, publish, image_rights } });
            }}
            onUpload={async (base64, shape) => {
              const response = await fetch(`${__BACKEND_URL__}/hall/operations/menu-image`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...scope, base64, shape, position: "centre" }) });
              if (!response.ok) throw new Error("UPLOAD_FAILED");
              const asset = await response.json();
              const url = panelMediaUrl(asset.url, __BACKEND_URL__, window.location.origin);
              if (!url) throw new Error("INVALID_UPLOADED_IMAGE");
              return { id: asset.id, url };
            }} />
          {vendor.venue_id === "hall_al_wahda_mall" &&
            vendor.id.startsWith("hv_wahda_") && (
              <Container>
                <Heading level="h2">{t("Imported menu review")}</Heading>
                <Text className="text-ui-fg-subtle">
                  {data.profile.description}
                </Text>
                <Text>
                  {" "}
                  {t(
                    "Review imported references and submit menu approval in the advanced workspace. Unknown prices remain unpriced until you confirm them.",
                  )}{" "}
                </Text>
                <a
                  href={`${panelWebUrl(import.meta.env.VITE_HALL_WEB_URL)}/halls/al-wahda-mall/${encodeURIComponent(vendor.id.slice("hv_wahda_".length))}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  {" "}
                  {t("View this restaurant’s research menu and sources")}{" "}
                </a>
              </Container>
            )}
          <Container>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Heading level="h2">
                {vendor.name} · {data.items.length} {t("menu items")}{" "}
              </Heading>
              <Badge color={data.profile.closed ? "orange" : "green"}>
                {t(data.profile.closed ? "Kitchen closed" : "Kitchen open")}
              </Badge>
              <Button
                data-testid="add-food-item"
                disabled={!data.categories.length || save.isPending}
                onClick={() => {
                  save.reset();
                  setEditing({
                    category_id: data.categories[0].id,
                    name: "",
                    name_ar: "",
                    description: "",
                    description_ar: "",
                    price_fils: 0,
                    vat_bps: data.tax_policy.allowed_vat_bps[0] ?? 500,
                    price_includes_vat:
                      data.tax_policy.price_tax_mode !== "excluded",
                    image_id: null,
                    modifiers: [],
                    allergens: [],
                    dietary: [],
                    available: false,
                    active: true,
                    position: Math.min(data.items.length, 10000),
                  });
                }}
              >
                {" "}
                {t("Add menu item")}{" "}
              </Button>
            </div>
            <div className="mt-4">
              <Label htmlFor="hall-search">{t("Search menu items")}</Label>
              <Input
                id="hall-search"
                data-testid="hall-search"
                value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                placeholder={t("Search by dish name")}
              />
            </div>
            <div className="mt-4 flex flex-col divide-y">
              {data.items.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-4"
                  >
                    <div>
                      <Text weight="plus">{item.name}</Text>
                      <Text className="text-ui-fg-subtle">
                        {
                          data.categories.find((c) => c.id === item.category_id)
                            ?.name
                        }{" "}
                        · AED {(item.price_fils / 100).toFixed(2)} ·{" "}
                        {t(item.available ? "Available" : "Unavailable")}
                      </Text>
                    </div>
                    <Button
                      data-testid={`edit-${item.id}`}
                      variant="secondary"
                      onClick={() => {
                        setEditing(editableItem(item));
                        save.reset();
                      }}
                    >
                      {" "}
                      {t("Edit")} {item.name}
                    </Button>
                  </div>
                ))}
              {!data.items.length && <Text className="py-4">{t("No matching menu items.")}</Text>}
              <nav aria-label={ar ? "صفحات المنتجات" : "Menu item pages"} className="flex items-center justify-between gap-4 py-4">
                <Button variant="secondary" disabled={page === 1 || menu.isFetching} onClick={() => setPage(page - 1)}>{ar ? "السابق" : "Previous"}</Button>
                <span>{ar ? "الصفحة" : "Page"} {page} / {Math.max(1, Math.ceil(data.pagination.total / 24))} · {data.pagination.total}</span>
                <Button variant="secondary" disabled={page * 24 >= data.pagination.total || menu.isFetching} onClick={() => setPage(page + 1)}>{ar ? "التالي" : "Next"}</Button>
              </nav>
            </div>
          </Container>
          {editing && (
            <Container key={`${editing.id}:${editing.version}`}>
              <Heading level="h2">
                {t(editing.id ? "Edit menu item" : "Add menu item")}
              </Heading>
              <form
                className="mt-4 flex flex-col gap-4"
                onSubmit={(event) => {
                  event.preventDefault();
                  const form = new FormData(event.currentTarget);
                  const price = String(form.get("price"));
                  if (!/^\d{1,5}(\.\d{1,2})?$/.test(price)) {
                    toast.error(
                      "Enter a valid AED price with up to two decimals.",
                    );
                    return;
                  }
                  const [whole, fraction = ""] = price.split(".");
                  submit(
                    {
                      type: "item",
                      item: {
                        ...editing,
                        name: String(form.get("name")).trim(),
                        name_ar: String(form.get("name_ar")).trim(),
                        category_id: String(form.get("category_id")),
                        description: String(form.get("description")).trim(),
                        description_ar: String(
                          form.get("description_ar"),
                        ).trim(),
                        active: form.get("active") === "on",
                        price_fils:
                          Number(whole) * 100 + Number(fraction.padEnd(2, "0")),
                        available: form.get("available") === "on",
                      },
                    },
                    String(form.get("reason")),
                  );
                }}
              >
                <div>
                  <Label htmlFor="dish-category">{t("Category")}</Label>
                  <Select name="category_id" defaultValue={editing.category_id}>
                    <Select.Trigger
                      id="dish-category"
                      data-testid="dish-category"
                    >
                      <Select.Value />
                    </Select.Trigger>
                    <Select.Content>
                      {data.categories.map((c) => (
                        <Select.Item key={c.id} value={c.id}>
                          {c.name}
                        </Select.Item>
                      ))}
                    </Select.Content>
                  </Select>
                </div>
                <div>
                  <Label htmlFor="dish-name">{t("Dish name")}</Label>
                  <Input
                    id="dish-name"
                    name="name"
                    required
                    maxLength={120}
                    defaultValue={editing.name}
                  />
                </div>
                <div>
                  <Label htmlFor="dish-name-ar">{t("Arabic dish name")}</Label>
                  <Input
                    id="dish-name-ar"
                    name="name_ar"
                    required
                    maxLength={120}
                    defaultValue={editing.name_ar}
                  />
                </div>
                <div>
                  <Label htmlFor="dish-price">{t("Price (AED)")}</Label>
                  <Input
                    id="dish-price"
                    name="price"
                    required
                    inputMode="decimal"
                    defaultValue={(editing.price_fils / 100).toFixed(2)}
                  />
                </div>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    name="available"
                    defaultChecked={editing.available}
                  />{" "}
                  {t(
                    "Available for ordering (venue and kitchen must also be open)",
                  )}{" "}
                </label>
                <div>
                  <Label htmlFor="dish-description">{t("Description")}</Label>
                  <Input
                    id="dish-description"
                    name="description"
                    maxLength={1500}
                    defaultValue={editing.description}
                  />
                </div>
                <div>
                  <Label htmlFor="dish-description-ar">
                    {" "}
                    {t("Arabic description")}{" "}
                  </Label>
                  <Input
                    id="dish-description-ar"
                    name="description_ar"
                    maxLength={1500}
                    defaultValue={editing.description_ar}
                  />
                </div>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    name="active"
                    defaultChecked={editing.active}
                  />{" "}
                  {t("Published in customer menus")}{" "}
                </label>
                <div>
                  <Label htmlFor="dish-reason">{t("Reason for change")}</Label>
                  <Input
                    id="dish-reason"
                    name="reason"
                    required
                    minLength={3}
                    maxLength={500}
                    placeholder={t("e.g. Verified restaurant price")}
                  />
                </div>
                {save.error && (
                  <Text role="alert">{t(errorMessage(save.error))}</Text>
                )}
                <div className="flex gap-2">
                  <Button
                    data-testid="save-food-item"
                    type="submit"
                    isLoading={save.isPending}
                  >
                    {" "}
                    {t("Save menu item")}{" "}
                  </Button>
                  <Button
                    variant="secondary"
                    type="button"
                    onClick={() => setEditing(null)}
                  >
                    {" "}
                    {t("Cancel")}{" "}
                  </Button>
                </div>
              </form>
            </Container>
          )}
          <Container>
            <Heading level="h2">{t("Menu categories")}</Heading>
            <form
              className="mt-4 flex flex-col gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                const form = new FormData(e.currentTarget);
                submit(
                  {
                    type: "category",
                    name: String(form.get("name")),
                    name_ar: String(form.get("name_ar")),
                    position: Math.min(data.categories.length, 10000),
                    active: true,
                  },
                  String(form.get("reason")),
                );
              }}
            >
              <Label htmlFor="category-name">{t("New category name")}</Label>
              <Input id="category-name" name="name" required maxLength={120} />
              <Label htmlFor="category-ar">{t("Arabic category name")}</Label>
              <Input id="category-ar" name="name_ar" required maxLength={120} />
              <Label htmlFor="category-reason">
                {t("Reason for category")}
              </Label>
              <Input
                id="category-reason"
                name="reason"
                required
                minLength={3}
                maxLength={500}
              />
              <Button
                type="submit"
                data-testid="add-category"
                isLoading={save.isPending}
              >
                {" "}
                {t("Add category")}{" "}
              </Button>
            </form>
          </Container>
          <Container>
            <Heading level="h2">{t("Kitchen service")}</Heading>
            <Text>
              {" "}
              {t(
                "Opening the kitchen does not override venue closure, operating hours or unavailable dishes.",
              )}{" "}
            </Text>
            <form
              key={`service-${data.profile.version}`}
              className="mt-4 flex flex-col gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                const form = new FormData(e.currentTarget);
                submit(
                  {
                    type: "service",
                    version: data.profile.version,
                    closed: form.get("closed") === "on",
                    paused_until: null,
                    pause_reason: "",
                    temporary_prep_minutes: null,
                    temporary_prep_until: null,
                  },
                  String(form.get("reason")),
                );
              }}
            >
              <label>
                <input
                  type="checkbox"
                  name="closed"
                  defaultChecked={data.profile.closed}
                />{" "}
                {t("Pause new orders (kitchen closed)")}{" "}
              </label>
              <Text size="small">
                {" "}
                {t(
                  "Saving clears temporary pauses and prep-time overrides. Scheduled hours remain in effect.",
                )}{" "}
              </Text>
              <Label htmlFor="kitchen-reason">
                {t("Reason for kitchen change")}
              </Label>
              <Input
                id="kitchen-reason"
                name="reason"
                required
                minLength={3}
                maxLength={500}
              />
              <Button
                type="submit"
                data-testid="save-kitchen"
                isLoading={save.isPending}
              >
                {" "}
                {t("Save kitchen status")}{" "}
              </Button>
            </form>
          </Container>
          <Container>
            <Heading level="h2">{t("Pickup and table delivery")}</Heading>
            <form
              key={data.profile.version}
              className="mt-4 flex flex-col gap-4"
              onSubmit={(event) => {
                event.preventDefault();
                const form = new FormData(event.currentTarget);
                const pickup = form.get("pickup") === "on",
                  table_delivery = form.get("table_delivery") === "on";
                if (!pickup && !table_delivery) {
                  toast.error(t("Enable pickup, table delivery, or both."));
                  return;
                }
                const p = data.profile;
                submit(
                  {
                    type: "profile",
                    version: p.version,
                    name: p.name,
                    name_ar: p.name_ar,
                    description: p.description,
                    description_ar: p.description_ar,
                    cuisine: p.cuisine,
                    cuisine_ar: p.cuisine_ar,
                    logo_id: p.logo_id,
                    prep_minutes: p.prep_minutes,
                    hours: p.hours,
                    closed_dates: p.closed_dates || [],
                    pickup,
                    table_delivery,
                    pickup_instructions: String(form.get("instructions")),
                    pickup_instructions_ar: p.pickup_instructions_ar,
                  },
                  String(form.get("reason")),
                );
              }}
            >
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  name="pickup"
                  defaultChecked={data.profile.pickup}
                />{" "}
                {t("Self-pickup")}{" "}
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  name="table_delivery"
                  defaultChecked={data.profile.table_delivery}
                />{" "}
                {t("Delivery to the table")}{" "}
              </label>
              <div>
                <Label htmlFor="pickup-instructions">
                  {t("Pickup instructions")}
                </Label>
                <Input
                  id="pickup-instructions"
                  name="instructions"
                  maxLength={300}
                  defaultValue={data.profile.pickup_instructions}
                />
              </div>
              <div>
                <Label htmlFor="service-reason">
                  {" "}
                  {t("Reason for service change")}{" "}
                </Label>
                <Input
                  id="service-reason"
                  name="reason"
                  minLength={3}
                  maxLength={500}
                  required
                />
              </div>
              <Button
                data-testid="save-food-service"
                type="submit"
                isLoading={save.isPending}
              >
                {" "}
                {t("Save service options")}{" "}
              </Button>
            </form>
          </Container>
        </>
      )}
    </div>
  );
}
