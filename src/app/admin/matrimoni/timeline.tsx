"use client";

import { useState } from "react";
import { SLOT_ORARI, aEditor, daEditor, leggiTimeline, ordinaRighe, scriviTimeline, type RigaEditor } from "@/lib/admin/timeline";

const vuota = (): RigaEditor => ({ ora: "", fase: "", luogo: "", nota: "", privata: false });
const piena = (r: RigaEditor) => !!(r.ora || r.fase.trim() || r.luogo.trim() || r.nota.trim());

/** Timeline a tabella: orari a quarti d'ora, momenti e luoghi suggeriti, righe extra; il testo resta per incollare. */
export function EditorTimeline({ iniziali, scalette, predefinita, luoghi, momenti }: {
  iniziali: RigaEditor[];
  scalette: { nome: string; righe: RigaEditor[] }[];
  predefinita: number;
  luoghi: string[];
  momenti: string[];
}) {
  const daScaletta = iniziali.length === 0 && scalette.length > 0;
  const [righe, setRighe] = useState<RigaEditor[]>(daScaletta ? scalette[predefinita].righe : iniziali.length ? iniziali : [vuota()]);
  const [avviso, setAvviso] = useState(daScaletta ? `Scaletta tipo "${scalette[predefinita].nome}": scegli orari e luoghi, poi salva.` : "");
  const [testo, setTesto] = useState<string | null>(null);

  const cambia = (i: number, campo: keyof RigaEditor, valore: string | boolean) => {
    const nuove = righe.map((r, j) => (j === i ? { ...r, [campo]: valore } : r));
    setRighe(campo === "ora" ? ordinaRighe(nuove) : nuove);
  };
  const sposta = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= righe.length) return;
    const nuove = [...righe];
    [nuove[i], nuove[j]] = [nuove[j], nuove[i]];
    setRighe(ordinaRighe(nuove));
  };
  const usaScaletta = (k: number) => {
    if (righe.some(piena) && !window.confirm(`Sostituire la timeline con la scaletta "${scalette[k].nome}"?`)) return;
    setRighe(scalette[k].righe);
    setAvviso(`Scaletta tipo "${scalette[k].nome}": scegli orari e luoghi, poi salva.`);
  };
  const usaTesto = () => {
    const { righe: lette, errori } = leggiTimeline(testo ?? "");
    if (errori.length) { setAvviso(errori.join(" · ")); return; }
    setRighe(lette.length ? ordinaRighe(aEditor(lette)) : [vuota()]);
    setTesto(null);
    setAvviso("Testo letto: controlla e salva.");
  };

  const perSposi = daEditor(righe).filter((r) => !r.nota_privata && r.ora);

  return (
    <div className="grid xl:grid-cols-[1fr_20rem] gap-4 items-start">
      <div className="flex flex-col gap-3 min-w-0">
        <input type="hidden" name="righe" value={JSON.stringify(righe)} />
        {scalette.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-xs text-tenue">
            <span>Scaletta tipo:</span>
            {scalette.map((s, k) => (
              <button key={k} type="button" onClick={() => usaScaletta(k)} className={`f-btn !py-1 !px-2.5 !text-xs ${k === predefinita ? "f-btn-pieno" : ""}`}>{s.nome}</button>
            ))}
          </div>
        )}
        {avviso && <p className="text-xs text-ok bg-ok-fondo rounded px-3 py-2">{avviso}</p>}

        <div className="hidden md:grid grid-cols-[6.5rem_minmax(9rem,1fr)_minmax(9rem,1fr)_minmax(8rem,1fr)_auto] gap-2 text-[0.75rem] text-tenue font-medium px-1">
          <span>Ora</span><span>Momento</span><span>Luogo</span><span>Nota per gli Sposi</span><span>Privata · ordine</span>
        </div>
        <ol className="flex flex-col gap-2">
          {righe.map((r, i) => (
            <li key={i} className={`grid grid-cols-2 md:grid-cols-[6.5rem_minmax(9rem,1fr)_minmax(9rem,1fr)_minmax(8rem,1fr)_auto] gap-2 items-center rounded-lg p-1 ${r.privata ? "bg-errore/5" : ""}`}>
              <select aria-label="Ora" value={r.ora} onChange={(e) => cambia(i, "ora", e.target.value)} className="f-inp !py-1.5 tabular-nums">
                <option value="">— senza ora</option>
                {r.ora && !SLOT_ORARI.includes(r.ora) && <option value={r.ora}>{r.ora.replace(":", ".")}</option>}
                {SLOT_ORARI.map((o) => <option key={o} value={o}>{o.replace(":", ".")}</option>)}
              </select>
              <input aria-label="Momento" list="tl-momenti" value={r.fase} onChange={(e) => cambia(i, "fase", e.target.value)} placeholder={r.privata ? "Nota privata" : "Momento"} className="f-inp !py-1.5" />
              <input aria-label="Luogo" list="tl-luoghi" value={r.luogo} onChange={(e) => cambia(i, "luogo", e.target.value)} placeholder="Luogo" className="f-inp !py-1.5" disabled={r.privata} />
              <input aria-label="Nota per gli Sposi" value={r.nota} onChange={(e) => cambia(i, "nota", e.target.value)} placeholder="Nota" className="f-inp !py-1.5" disabled={r.privata} />
              <div className="flex items-center gap-1.5 col-span-2 md:col-span-1 justify-end">
                <label className="flex items-center gap-1 text-xs text-tenue" title="Nota privata: mai agli Sposi">
                  <input type="checkbox" checked={r.privata} onChange={(e) => cambia(i, "privata", e.target.checked)} /> priv.
                </label>
                <button type="button" onClick={() => sposta(i, -1)} disabled={i === 0} className="px-1.5 text-tenue hover:text-testo disabled:opacity-30" aria-label="Sposta su">↑</button>
                <button type="button" onClick={() => sposta(i, 1)} disabled={i === righe.length - 1} className="px-1.5 text-tenue hover:text-testo disabled:opacity-30" aria-label="Sposta giù">↓</button>
                <button type="button" onClick={() => setRighe(righe.length > 1 ? righe.filter((_, j) => j !== i) : [vuota()])} className="px-1.5 text-tenue hover:text-errore" aria-label="Elimina riga">✕</button>
              </div>
            </li>
          ))}
        </ol>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setRighe([...righe, vuota()])} className="f-btn !py-1.5 !px-3 !text-sm">+ Riga</button>
          <button type="button" onClick={() => setRighe([...righe, { ...vuota(), privata: true }])} className="f-btn !py-1.5 !px-3 !text-sm">+ Nota privata</button>
        </div>

        <details className="text-sm" open={testo !== null} onToggle={(e) => setTesto((e.currentTarget as HTMLDetailsElement).open ? scriviTimeline(daEditor(righe)) : null)}>
          <summary className="cursor-pointer text-tenue text-xs">Come testo (per incollare una timeline già scritta)</summary>
          {testo !== null && (
            <div className="mt-2 flex flex-col gap-2">
              <p className="text-xs text-tenue">Una riga per momento: <code>16.00 Rito civile | Luogo | nota</code> · <code># nota privata</code></p>
              <textarea aria-label="Timeline come testo" rows={10} value={testo} onChange={(e) => setTesto(e.target.value)} className="f-inp font-mono text-sm leading-6" />
              <div><button type="button" onClick={usaTesto} className="f-btn !py-1.5 !px-3 !text-sm">Usa questo testo</button></div>
            </div>
          )}
        </details>

        <datalist id="tl-momenti">{momenti.map((m) => <option key={m} value={m} />)}</datalist>
        <datalist id="tl-luoghi">{luoghi.map((l) => <option key={l} value={l} />)}</datalist>
      </div>

      <aside className="f-carta p-5 text-sm xl:sticky xl:top-20">
        <p className="text-xs text-tenue mb-3">Come la vedono gli Sposi</p>
        {perSposi.length ? (
          <ol className="relative border-l border-bordo ml-1.5">{perSposi.map((r, i) => (
            <li key={i} className="pl-4 pb-3 last:pb-0 relative">
              <span className="absolute -left-[5px] top-1.5 size-2.5 rounded-full bg-accento" aria-hidden="true" />
              <span className="titolo tabular-nums font-semibold">{r.ora?.replace(":", ".")}</span>
              <span className="block">{r.fase}</span>
              {r.luogo && <span className="block text-tenue text-xs">{r.luogo}</span>}
              {r.nota && <span className="block text-tenue text-xs italic">{r.nota}</span>}
            </li>
          ))}</ol>
        ) : <p className="text-tenue">Ancora nessuna riga con l&apos;orario.</p>}
        <p className="mt-4 text-xs text-tenue">Le righe senza orario e le note private non compaiono agli Sposi né in calendario. Dalle 0.00 alle 5.45 è notte: giorno dopo.</p>
      </aside>
    </div>
  );
}
