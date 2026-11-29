"use client";

import { useState } from "react";

type Location = { id: string; nome: string; comune: string | null };

/** Scelta della location, con "Nuova location…" che apre i campi per aggiungerla al salvataggio. */
export function SceltaLocation({ location, iniziale, className }: { location: Location[]; iniziale: string; className: string }) {
  const [v, setV] = useState(iniziale);
  return (
    <div className="flex flex-col gap-2">
      <select name="location_id" value={v} onChange={(e) => setV(e.target.value)} className={className}>
        <option value="">—</option>
        {location.map((l) => <option key={l.id} value={l.id}>{l.nome}{l.comune ? ` - ${l.comune}` : ""}</option>)}
        <option value="nuova">+ Nuova location…</option>
      </select>
      {v === "nuova" && (
        <div className="grid grid-cols-[1fr_1fr_5rem] gap-2">
          <input name="nuova_location_nome" placeholder="Nome (es. Villa Rossi)" required maxLength={120} className={className} />
          <input name="nuova_location_comune" placeholder="Comune" maxLength={80} className={className} />
          <input name="nuova_location_provincia" placeholder="Prov." maxLength={2} className={`${className} uppercase`} />
        </div>
      )}
    </div>
  );
}
