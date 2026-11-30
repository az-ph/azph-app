"use client";

import { useActionState } from "react";
import { controllaOrari, type EsitoOrari } from "./azioni";

const leggi = (k: string, v: string | null) => (!v ? "—" : k === "data_fine" ? v.slice(0, 10).split("-").reverse().join(".") : v.slice(0, 5).replace(":", "."));
const NOMI: Record<string, string> = { ora_inizio: "inizio", ora_fine: "fine", data_fine: "data fine" };

export function ControlloOrari() {
  const [esito, azione, inCorso] = useActionState<EsitoOrari, FormData>(controllaOrari, {});
  return (
    <div className="f-carta p-5 sm:p-6 space-y-4">
      <div>
        <h2 className="text-[0.9375rem] font-semibold">Orari dalla timeline</h2>
        <p className="text-sm text-tenue">Confronta ora di inizio, ora di fine e data di fine di ogni Matrimonio con la sua timeline. Salvando la timeline si aggiornano da soli.</p>
      </div>
      <form action={azione} className="flex gap-3">
        <button name="azione" value="prova" disabled={inCorso} className="f-btn">{inCorso ? "Controllo…" : "Controlla"}</button>
        <button name="azione" value="scrivi" disabled={inCorso || !esito.diff?.length || esito.scritto} className="f-btn f-btn-pieno">Allinea alla timeline</button>
      </form>
      {esito.errore && <p className="text-errore">{esito.errore}</p>}
      {esito.scritto && <p className="p-3 rounded-[12px] bg-ok-fondo">Fatto: {esito.diff?.length} Matrimoni allineati.</p>}
      {esito.diff && !esito.scritto && (esito.diff.length === 0 ? <p className="text-sm">Tutto allineato.</p> : (
        <table className="text-sm"><thead><tr className="text-left text-tenue"><th className="pr-4">Codice</th><th className="pr-4">Cosa</th><th className="pr-4">Ora</th><th>Dalla timeline</th></tr></thead>
          <tbody>{esito.diff.flatMap((d) => Object.keys(d.nuovi).map((k) => (
            <tr key={d.id + k}><td className="pr-4 tabular-nums">{d.codice_id}</td><td className="pr-4">{NOMI[k]}</td>
              <td className="pr-4 tabular-nums">{leggi(k, d.attuali[k])}</td><td className="tabular-nums">{leggi(k, d.nuovi[k])}</td></tr>
          )))}</tbody></table>
      ))}
    </div>
  );
}
