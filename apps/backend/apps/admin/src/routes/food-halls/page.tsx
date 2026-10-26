import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Container, Heading, Text, Input, Label, Button, Badge } from "@medusajs/ui";
import { Buildings } from "@medusajs/icons";
import type { RouteConfig } from "@mercurjs/dashboard-sdk";
import { panelWebUrl } from "../../../../panel-web-url";
declare const __BACKEND_URL__: string;
export const config: RouteConfig = { label: "Locations", icon: Buildings, rank: 0 };
type Hall = { id: string; name: string; name_ar: string; active: boolean; ordering_open: boolean };
async function hallsRequest(body?: unknown, page = 1) {
  const response = await fetch(`${__BACKEND_URL__}/hall/operations/halls${body ? "" : `?limit=24&offset=${(page - 1) * 24}`}`, {
    credentials: "include", method: body ? "POST" : "GET",
    ...(body ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}),
  });
  if (!response.ok) throw new Error(response.status === 401 || response.status === 403
    ? "A platform administrator session with verified MFA is required."
    : "Could not confirm this request. Retry without changing the form.");
  return response.json();
}
export default function FoodHalls() {
  const cache = useQueryClient();
  const [page, setPage] = useState(1);
  const [name, setName] = useState("");
  const [nameAr, setNameAr] = useState("");
  const [reason, setReason] = useState("");
  const key = useRef<{ signature: string; key: string }>();
  const halls = useQuery<{ halls: Hall[]; pagination: { total: number } }>({ queryKey: ["food-halls", page], queryFn: () => hallsRequest(undefined, page), retry: false });
  const create = useMutation({ mutationFn: async () => {
    const signature = JSON.stringify({ name, name_ar: nameAr, reason });
    if (key.current?.signature !== signature) key.current = { signature, key: crypto.randomUUID() };
    return hallsRequest({ name, name_ar: nameAr, reason, key: key.current.key });
  }, onSuccess: () => {
    setName(""); setNameAr(""); setReason(""); key.current = undefined;
    void cache.invalidateQueries({ queryKey: ["food-halls"] });
  } });
  return <Container className="flex flex-col gap-6">
    <div><Heading level="h1">Locations / المواقع</Heading>
      <Text>Manage restaurant locations and food halls. New locations start unpublished with ordering disabled.</Text></div>
    {halls.isPending && <p role="status">Loading locations…</p>}
    {halls.error && <div role="alert"><p>{halls.error.message}</p><Button variant="secondary" onClick={() => void halls.refetch()}>Retry</Button></div>}
    <div className="grid gap-4 md:grid-cols-2">
      {halls.data?.halls.map(hall => <section key={hall.id} className="rounded-lg border p-4">
        <Heading level="h2">{hall.name}</Heading><p lang="ar" dir="rtl">{hall.name_ar}</p>
        <Badge>{hall.active ? "Published" : "Draft"}</Badge>{" "}<Badge>{hall.ordering_open ? "Ordering enabled" : "Ordering disabled"}</Badge>
        <p className="mt-2 break-all text-sm">{hall.id}</p>
        <Text>Configure venue identity, tables, vendors and payment acceptance before opening service.</Text>
        <nav aria-label={`${hall.name} workspaces`} className="mt-3 flex flex-wrap gap-3">
          {[["venue", "Location & tables"], ["operations", "Operations & vendors"], ["payments", "Payments"], ["settlements", "Settlements"]].map(([path, label]) =>
            <a className="underline" key={path} href={`${panelWebUrl(import.meta.env.VITE_HALL_WEB_URL)}/${path}?venue_id=${encodeURIComponent(hall.id)}`}>{label}</a>)}
        </nav>
      </section>)}
    </div>
    <nav aria-label="Location pages" className="flex items-center justify-between gap-4">
      <Button variant="secondary" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous / السابق</Button>
      <span>{page} / {Math.max(1, Math.ceil((halls.data?.pagination.total || 0) / 24))}</span>
      <Button variant="secondary" disabled={page * 24 >= (halls.data?.pagination.total || 0)} onClick={() => setPage(page + 1)}>Next / التالي</Button>
    </nav>
    <form className="flex max-w-xl flex-col gap-3" onSubmit={event => { event.preventDefault(); create.mutate(); }}>
      <Heading level="h2">Create a draft location</Heading>
      <Label htmlFor="hall-name">Location name</Label><Input id="hall-name" value={name} onChange={event => setName(event.target.value)} required maxLength={100} />
      <Label htmlFor="hall-name-ar">Arabic name / الاسم بالعربية</Label><Input id="hall-name-ar" dir="rtl" lang="ar" value={nameAr} onChange={event => setNameAr(event.target.value)} required maxLength={100} />
      <Label htmlFor="hall-reason">Reason for creating this location</Label><Input id="hall-reason" value={reason} onChange={event => setReason(event.target.value)} required minLength={3} maxLength={500} />
      {create.error && <p role="alert">{create.error.message}</p>}
      {create.isSuccess && <p role="status">Draft created. It is not accepting orders.</p>}
      <Button type="submit" isLoading={create.isPending} disabled={!halls.data || create.isPending}>Create draft location</Button>
    </form>
  </Container>;
}
