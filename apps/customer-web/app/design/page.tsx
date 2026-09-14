import { notFound } from "next/navigation";
import { Suspense } from "react";
import Prototype from "../../components/prototype";
export default function Design() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <Suspense
      fallback={
        <main id="main" tabIndex={-1} className="page">
          <h1>Courtyard</h1>
          <p>Loading design reference…</p>
        </main>
      }
    >
      <Prototype />
    </Suspense>
  );
}
