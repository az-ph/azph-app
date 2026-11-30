"use client";

import { useState } from "react";

type Riga = { ruolo: string; nome: string; instagram: string };

/** Fornitori del Matrimonio: una riga per fornitore (ruolo, nome, profilo). Nomi e ruoli suggeriti dall'anagrafica. */
export function EditorFornitori({ iniziali, anagrafica, categorie }: {
  iniziali: Riga[]; anagrafica: { nome: string; instagram: string | null }[]; categorie: string[];
}) {
  const [righe, setRighe] = useState<Riga[]>(iniziali.length ? iniziali : [{ ruolo: "", nome: "", instagram: "" }]);
  const ig = new Map(anagrafica.map((a) => [a.nome.trim().toLowerCase(), a.instagram ?? ""]));
  const cambia = (i: number, k: keyof Riga, v: string) => setRighe((r) => r.map((x, j) => {
    if (j !== i) return x;
    const n = { ...x, [k]: v };
    // nome noto: il profilo arriva dall'anagrafica
    if (k === "nome" && ig.has(v.trim().toLowerCase())) n.instagram = ig.get(v.trim().toLowerCase()) ? `@${ig.get(v.trim().toLowerCase())}` : "";
    return n;
  }));
  const sposta = (i: number, d: number) => setRighe((r) => {
    const j = i + d;
    if (j < 0 || j >= r.length) return r;
    const c = [...r];
    [c[i], c[j]] = [c[j], c[i]];
    return c;
  });
  return (
    <div className="flex flex-col gap-2">
      <datalist id="fm-nomi">{anagrafica.map((a) => <option key={a.nome} value={a.nome} />)}</datalist>
      <datalist id="fm-ruoli">{categorie.map((c) => <option key={c} value={c} />)}</datalist>
      <div className="hidden sm:grid grid-cols-[10rem_1fr_12rem_5.5rem] gap-2 text-[0.8125rem] text-tenue font-medium">
        <span>Ruolo</span><span>Fornitore</span><span>Instagram</span><span />
      </div>
      {righe.map((r, i) => (
        <div key={i} className="grid grid-cols-2 sm:grid-cols-[10rem_1fr_12rem_5.5rem] gap-2 items-center">
          <input name="ruolo" list="fm-ruoli" value={r.ruolo} onChange={(e) => cambia(i, "ruolo", e.target.value)} placeholder="Flower, Music…" aria-label="Ruolo" className="f-inp" />
          <input name="nome" list="fm-nomi" value={r.nome} onChange={(e) => cambia(i, "nome", e.target.value)} placeholder="Nome del fornitore" aria-label="Fornitore" className="f-inp" />
          <input name="instagram" value={r.instagram} onChange={(e) => cambia(i, "instagram", e.target.value)} placeholder="@profilo" aria-label="Instagram" className="f-inp" />
          <div className="flex gap-1 justify-end">
            <button type="button" onClick={() => sposta(i, -1)} aria-label="Sposta su" className="f-btn !px-2 !py-1">↑</button>
            <button type="button" onClick={() => sposta(i, 1)} aria-label="Sposta giù" className="f-btn !px-2 !py-1">↓</button>
            <button type="button" onClick={() => setRighe((x) => x.filter((_, j) => j !== i))} aria-label="Togli" className="f-btn !px-2 !py-1">×</button>
          </div>
        </div>
      ))}
      <button type="button" onClick={() => setRighe((x) => [...x, { ruolo: "", nome: "", instagram: "" }])} className="f-btn w-fit">+ Aggiungi fornitore</button>
      <p className="text-xs text-tenue">Un nome nuovo entra anche nell&apos;anagrafica. Il profilo Instagram scritto qui completa l&apos;anagrafica se lì manca; per cambiarlo vai in Anagrafiche → Fornitori.</p>
    </div>
  );
}
