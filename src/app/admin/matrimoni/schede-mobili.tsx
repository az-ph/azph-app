"use client";

import { useRouter } from "next/navigation";

/** Schede del Matrimonio da telefono: un menu a tendina al posto delle otto linguette. */
export function SchedeMobili({ schede, attiva }: { schede: readonly { k: string; t: string }[]; attiva: string }) {
  const router = useRouter();
  return (
    <label className="lg:hidden flex flex-col gap-1.5 text-sm mb-6">
      <span className="text-xs text-tenue">Sezione</span>
      <select className="f-inp" value={attiva} onChange={(e) => router.push(`?tab=${e.target.value}`)}>
        {schede.map((x) => <option key={x.k} value={x.k}>{x.t}</option>)}
      </select>
    </label>
  );
}
