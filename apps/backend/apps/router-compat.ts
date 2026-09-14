// Medusa 2.18's optional native panels still import the v6 loader helpers.
// Keep the patched v7 router/navigation implementation and adapt only those
// response helpers. Promise-valued loader data is native in React Router 7.
export * from "react-router";
export { HydratedRouter, RouterProvider } from "react-router/dom";
import { data as loaderData } from "react-router";
export function json(value: unknown, init: ResponseInit | number = {}) {
  const options = typeof init === "number" ? { status: init } : init;
  const headers = new Headers(options.headers);
  if (!headers.has("Content-Type"))
    headers.set("Content-Type", "application/json; charset=utf-8");
  return new Response(JSON.stringify(value), { ...options, headers });
}
export function defer<T>(value: T, init?: ResponseInit | number) {
  return init === undefined ? value : loaderData(value, init);
}
