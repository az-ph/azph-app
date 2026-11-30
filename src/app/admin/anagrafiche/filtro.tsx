"use client";

import { useState } from "react";

/** Cerca nell'elenco senza passare dall'indirizzo: nasconde le righe [data-cerca] che non contengono il testo. */
export function Filtro({ ambito, segnaposto }: { ambito: string; segnaposto: string }) {
  const [q, setQ] = useState("");
  const t = q.trim().toLowerCase().replace(/["\\]/g, "");
  return (
    <>
      <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={segnaposto} aria-label={segnaposto} className="f-inp max-w-xs" />
      {t && <style>{`#${ambito} [data-cerca]:not([data-cerca*="${t}"]) { display: none; }`}</style>}
    </>
  );
}
