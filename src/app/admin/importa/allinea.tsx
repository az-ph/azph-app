"use client";

import { useActionState } from "react";
import { aggiornaDalFoglio, type EsitoAllinea } from "./azioni";

const STATI: Record<string, string> = {
  qte_to_contact: "Da contattare", qte_contatto: "Primo contatto", qte_quote: "Preventivo", wdg_confermato: "Confermato",
  wdg_lightroom: "Lightroom", wdg_invoice: "Saldo", wdg_album_todo: "Album da fare", wdg_album: "Album",
  clo_completed: "Chiuso", clo_lost: "Perso", clo_no_answer: "Nessuna risposta",
};
const leggibile = (cosa: string, v: string) => (cosa === "stato" ? STATI[v] ?? v : v.split("-").reverse().join("."));

export function AggiornaDalFoglio() {
  const [esito, azione, inCorso] = useActionState<EsitoAllinea, FormData>(aggiornaDalFoglio, {});
  const p = esito.piano;
  return (
    <div className="f-carta p-5 sm:p-6 space-y-4">
      <div>
        <h2 className="text-[0.9375rem] font-semibold">Aggiorna dal foglio</h2>
        <p className="text-sm text-tenue">Non cancella niente: allinea il listino (voci nuove e testi o prezzi cambiati), i vecchi link completi e le date di consegna e proposta album che mancano nell&apos;app. Le altre differenze le mostra, da sistemare a mano.</p>
      </div>
      <form action={azione} className="space-y-3">
        <input name="file" type="file" accept=".xlsx" required className="block text-sm file:mr-3 file:rounded-[10px] file:border file:border-bordo file:bg-carta file:text-testo file:px-3 file:py-1.5" />
        <div className="flex gap-3">
          <button name="azione" value="prova" disabled={inCorso} className="f-btn">{inCorso ? "Lettura…" : "Confronta (non scrive niente)"}</button>
          <button name="azione" value="scrivi" disabled={inCorso || !esito.prova} className="f-btn f-btn-pieno"
            title={esito.prova ? "" : "Prima confronta con lo stesso file"}>Scrivi ciò che manca</button>
        </div>
      </form>
      {esito.errore && <p className="text-errore">{esito.errore}</p>}
      {esito.scritto && <p className="p-3 rounded-[12px] bg-ok-fondo">Fatto: link e date aggiornati.</p>}
      {p && (
        <div className="text-sm space-y-3">
          <p>{esito.scritto ? "Scritti" : "Da scrivere"}: {p.vociNuove.length} voci di listino nuove{p.vociNuove.length ? ` (${p.vociNuove.map((v) => String(v.codice)).join(", ")})` : ""}, {p.vociModificate.length} voci di listino aggiornate{p.vociModificate.length ? ` (${p.vociModificate.map((v) => `${v.codice}: ${Object.keys(v.campi).join(", ")}`).join("; ")})` : ""}, {p.legacyNuovi.length + p.legacySlug.length} vecchi link, {p.date.length} Matrimoni con date mancanti.</p>
          <div>
            <h3 className="font-medium">Differenze da sistemare ({p.differenze.length})</h3>
            {p.differenze.length === 0 ? <p className="text-tenue">Nessuna.</p> : (
              <table className="mt-1"><thead><tr className="text-left text-tenue"><th className="pr-4">Codice</th><th className="pr-4">Cosa</th><th className="pr-4">Foglio</th><th>App</th></tr></thead>
                <tbody>{p.differenze.map((d, i) => (
                  <tr key={i}><td className="pr-4 tabular-nums">{d.codice_id}</td><td className="pr-4">{d.cosa}</td>
                    <td className="pr-4">{leggibile(d.cosa, d.foglio)}</td><td>{leggibile(d.cosa, d.app)}</td></tr>
                ))}</tbody></table>
            )}
          </div>
          {p.soloFoglio.length > 0 && <p><b>Solo nel foglio:</b> {p.soloFoglio.join(", ")}</p>}
          {p.soloApp.length > 0 && <p><b>Solo nell&apos;app:</b> {p.soloApp.join(", ")}</p>}
        </div>
      )}
    </div>
  );
}
