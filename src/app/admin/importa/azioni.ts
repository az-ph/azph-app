"use server";

import { leggiWorkbook, type Resoconto } from "@/lib/importa/foglio";
import { statoAccesso, supabaseSessione } from "@/lib/supabase/sessione";
import { aPagine } from "@/lib/supabase/pagine";
import { ISTANZA_AZPH } from "../../../../istanze/azph";
import SITI_FORNITORI from "../../../../istanze/azph/siti-fornitori.json";

export type EsitoImport = {
  errore?: string;
  resoconto?: Resoconto;
  importato?: Record<string, number>;
  prova?: boolean;
};

const MAX_BYTE = 5.5 * 1024 * 1024;


export async function importa(_prec: EsitoImport, form: FormData): Promise<EsitoImport> {
  const accesso = await statoAccesso();
  if (accesso.stato !== "admin") return { errore: "Accesso non valido." };

  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return { errore: "Scegli il file .xlsx del foglio Matrimoni." };
  if (file.size > MAX_BYTE) return { errore: "Il file supera 5,5 MB." };
  if (!file.name.toLowerCase().endsWith(".xlsx")) return { errore: "Serve il file in formato .xlsx." };

  let letto;
  try {
    letto = leggiWorkbook(new Uint8Array(await file.arrayBuffer()));
  } catch (e) {
    return { errore: "Il file non si legge: " + (e instanceof Error ? e.message : "formato non riconosciuto") };
  }

  if (form.get("azione") !== "importa") return { resoconto: letto.resoconto, prova: true };

  const supabase = await supabaseSessione();
  const { data, error } = await supabase.rpc("importa_foglio", { dati: letto.dati });
  if (error) return { errore: "Importazione annullata, nessun dato scritto: " + error.message, resoconto: letto.resoconto };
  // Link vecchi completi (lo slug non passa dalla funzione di importazione)
  for (const m of letto.dati.matrimoni) {
    if (m.codice_legacy && m.legacy_slug) {
      await supabase.from("codice_legacy").update({ slug: m.legacy_slug }).eq("codice4", (m.codice_legacy as string).toLowerCase());
    }
  }
  // Consegna delle foto e proposta dell'album (colonne degli automatismi del foglio)
  for (const m of letto.dati.matrimoni) {
    if (!m.foto_consegnate_il && !m.album_proposto_il) continue;
    // solo i valori presenti nel foglio: non si cancella ciò che l'app ha già segnato
    const agg = Object.fromEntries((["foto_consegnate_il", "album_proposto_il"] as const).filter((k) => m[k]).map((k) => [k, m[k]]));
    await supabase.from("matrimonio").update(agg)
      .eq("codice_id", m.codice_id as string);
  }
  // Impostazioni, testi della pagina e contratto di AZ-ph (solo se mancano).
  const ist = await supabase.rpc("importa_istanza", { dati: ISTANZA_AZPH });
  if (ist.error) return { errore: "Dati importati, ma impostazioni e testi no: " + ist.error.message, resoconto: letto.resoconto };
  return { resoconto: letto.resoconto, importato: data as Record<string, number> };
}

/** Ricarica impostazioni e testi della pagina Sposi da istanze/azph (il contratto non si tocca). */
export async function aggiornaTesti(): Promise<{ ok?: true; errore?: string }> {
  const accesso = await statoAccesso();
  if (accesso.stato !== "admin") return { errore: "Accesso non valido." };
  const supabase = await supabaseSessione();
  const { error } = await supabase.rpc("importa_istanza", { dati: ISTANZA_AZPH });
  return error ? { errore: error.message } : { ok: true };
}

export type EsitoAllinea = {
  errore?: string;
  prova?: boolean;
  scritto?: boolean;
  piano?: import("@/lib/importa/allinea").Piano;
  fornitori?: import("@/lib/admin/fornitori").PianoFornitori;
  riordinati?: number;
  profili?: ReturnType<typeof import("@/lib/admin/fornitori").pianoProfiliSposi>;
};

/** Aggiorna dal foglio: scrive solo ciò che manca (slug dei vecchi link, date), mostra le differenze. Non cancella niente. */
export async function aggiornaDalFoglio(_prec: EsitoAllinea, form: FormData): Promise<EsitoAllinea> {
  const accesso = await statoAccesso();
  if (accesso.stato !== "admin") return { errore: "Accesso non valido." };
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return { errore: "Scegli il file .xlsx del foglio Matrimoni." };
  if (file.size > MAX_BYTE) return { errore: "Il file supera 5,5 MB." };
  if (!file.name.toLowerCase().endsWith(".xlsx")) return { errore: "Serve il file in formato .xlsx." };

  let letto;
  try {
    letto = leggiWorkbook(new Uint8Array(await file.arrayBuffer()));
  } catch (e) {
    return { errore: "Il file non si legge: " + (e instanceof Error ? e.message : "formato non riconosciuto") };
  }

  const supabase = await supabaseSessione();
  const [app, legacy, voci, forn, coll, sp] = await Promise.all([
    supabase.from("matrimonio").select("id, codice_id, stato, data_inizio, foto_consegnate_il, album_proposto_il, esempio").is("anonimizzato_il", null),
    supabase.from("codice_legacy").select("codice4, matrimonio_id, slug"),
    supabase.from("voce_listino").select("codice, ordine, voce, descrizione, prezzo, prezzo_barrato, gruppo, collegata_a, solo_se, riepilogo, attiva"),
    aPagine((da, a) => supabase.from("fornitore").select("id, nome, categoria, instagram, sito").order("id").range(da, a)),
    aPagine<{ matrimonio_id: string; fornitore_id: string; ordine: number; fornitore: { nome: string } | null }>((da, a) => supabase.from("matrimonio_fornitore").select("matrimonio_id, fornitore_id, ordine, fornitore(nome)").order("matrimonio_id").order("fornitore_id").range(da, a) as never),
    aPagine<{ matrimonio_id: string; ordine: number; nome: string | null; instagram: string | null }>((da, a) =>
      supabase.from("sposo").select("matrimonio_id, ordine, nome, instagram").order("matrimonio_id").order("ordine").range(da, a)),
  ]);
  if (app.error || legacy.error || voci.error || forn.error || coll.error || sp.error) return { errore: "Lettura dei dati dell'app non riuscita." };

  const { pianoAllineamento } = await import("@/lib/importa/allinea");
  const { pianoFornitori, pianoProfiliSposi, pianoOrdine, chiaveNome } = await import("@/lib/admin/fornitori");
  // Il listino ora si modifica nell'app: dal foglio si mostrano solo le differenze, senza scriverle.
  const piano = pianoAllineamento(letto.dati.matrimoni as never, (app.data ?? []) as never, legacy.data ?? [],
    { foglio: letto.dati.listino, app: (voci.data ?? []) as Record<string, unknown>[] });
  const fornitori = pianoFornitori({
    storico: letto.dati.fornitori as never,
    anagrafica: letto.dati.anagraficaFornitori ?? [],
    matrimoni: letto.dati.matrimoni as never,
    siti: SITI_FORNITORI.siti,
  }, { fornitori: forn.data ?? [], matrimoni: app.data ?? [], conFornitori: new Set((coll.data ?? []).map((c) => c.matrimonio_id)) });
  const ordine = pianoOrdine(letto.dati.matrimoni as never, {
    matrimoni: app.data ?? [],
    collegamenti: coll.data.map((c) => ({ matrimonio_id: c.matrimonio_id, fornitore_id: c.fornitore_id, ordine: c.ordine, nome: c.fornitore?.nome ?? "" })),
  });
  const profili = pianoProfiliSposi(letto.dati.matrimoni as never, { matrimoni: app.data ?? [], sposi: sp.data });
  const riordinati = new Set(ordine.map((x) => x.matrimonio_id)).size;
  if (form.get("azione") !== "scrivi") return { piano, fornitori, profili, riordinati, prova: true };

  for (const x of ordine) {
    const r = await supabase.from("matrimonio_fornitore").update({ ordine: x.ordine }).eq("matrimonio_id", x.matrimonio_id).eq("fornitore_id", x.fornitore_id);
    if (r.error) return { errore: "Ordine dei fornitori non salvato.", piano, fornitori, profili };
  }
  for (const x of profili.profili) {
    const r = await supabase.from("sposo").update({ instagram: x.instagram }).eq("matrimonio_id", x.matrimonio_id).eq("ordine", x.ordine).is("instagram", null);
    if (r.error) return { errore: `${x.codice_id}: profilo degli Sposi non salvato.`, piano, fornitori, profili };
  }

  // Fornitori: prima l'anagrafica, poi i collegamenti ai Matrimoni
  if (fornitori.nuovi.length) {
    const r = await supabase.from("fornitore").insert(fornitori.nuovi);
    if (r.error) return { errore: `Fornitori: ${r.error.message}`, piano, fornitori };
  }
  for (const f of fornitori.instagram) {
    const r = await supabase.from("fornitore").update({ instagram: f.instagram }).eq("id", f.id).is("instagram", null);
    if (r.error) return { errore: `Fornitore ${f.nome}: ${r.error.message}`, piano, fornitori };
  }
  for (const f of fornitori.siti) {
    const r = await supabase.from("fornitore").update({ sito: f.sito }).eq("id", f.id).is("sito", null);
    if (r.error) return { errore: `Fornitore ${f.nome}: ${r.error.message}`, piano, fornitori };
  }
  if (fornitori.collegamenti.length) {
    const tutti = await aPagine((da, a) => supabase.from("fornitore").select("id, nome").order("id").range(da, a));
    if (tutti.error) return { errore: "Lettura dei fornitori non riuscita.", piano, fornitori };
    const id = new Map<string, string>();
    for (const f of tutti.data ?? []) if (!id.has(chiaveNome(f.nome))) id.set(chiaveNome(f.nome), f.id);
    const righe = fornitori.collegamenti.filter((c) => id.has(chiaveNome(c.nome)))
      .map((c, i, tutte) => ({ matrimonio_id: c.matrimonio_id, fornitore_id: id.get(chiaveNome(c.nome))!, ruolo: c.ruolo,
        ordine: tutte.slice(0, i + 1).filter((x) => x.matrimonio_id === c.matrimonio_id).length }));
    const r = await supabase.from("matrimonio_fornitore").upsert(righe, { onConflict: "matrimonio_id,fornitore_id", ignoreDuplicates: true });
    if (r.error) return { errore: `Fornitori dei Matrimoni: ${r.error.message}`, piano, fornitori };
  }
  for (const l of piano.legacyNuovi) {
    const r = await supabase.from("codice_legacy").insert(l);
    if (r.error) return { errore: `Codice ${l.codice4}: ${r.error.message}`, piano };
  }
  for (const l of piano.legacySlug) {
    const r = await supabase.from("codice_legacy").update({ slug: l.slug }).eq("codice4", l.codice4).is("slug", null);
    if (r.error) return { errore: `Codice ${l.codice4}: ${r.error.message}`, piano };
  }
  for (const d of piano.date) {
    const r = await supabase.from("matrimonio").update(d.agg).eq("id", d.id);
    if (r.error) return { errore: `${d.codice_id}: ${r.error.message}`, piano };
  }
  return { piano, fornitori, profili, riordinati, scritto: true };
}

export type EsitoOrari = {
  errore?: string;
  scritto?: boolean;
  diff?: { id: string; codice_id: string; attuali: Record<string, string | null>; nuovi: Record<string, string | null> }[];
};

/** Controllo: ora di inizio, ora di fine e data di fine di tutti i Matrimoni rispetto alla timeline. */
export async function controllaOrari(_prec: EsitoOrari, form: FormData): Promise<EsitoOrari> {
  const accesso = await statoAccesso();
  if (accesso.stato !== "admin") return { errore: "Accesso non valido." };
  const supabase = await supabaseSessione();
  const m = await supabase.from("matrimonio").select("id, codice_id, data_inizio, ora_inizio, ora_fine, data_fine").is("anonimizzato_il", null).eq("esempio", false);
  // la timeline supera le 1.000 righe: si legge a pagine
  const righe: { matrimonio_id: string; giorno: number; ora: string | null; nota_privata: boolean }[] = [];
  for (let da = 0; ; da += 1000) {
    const p = await supabase.from("timeline").select("matrimonio_id, giorno, ora, nota_privata, ordine")
      .order("matrimonio_id").order("giorno").order("ordine").range(da, da + 999);
    if (p.error) return { errore: "Lettura della timeline non riuscita." };
    righe.push(...(p.data ?? []));
    if ((p.data ?? []).length < 1000) break;
  }
  if (m.error) return { errore: "Lettura dei dati non riuscita." };
  const t = { data: righe };
  const { orariDaTimeline, differenzeOrari } = await import("@/lib/admin/orari");
  const perM = new Map<string, { giorno: number; ora: string | null; nota_privata: boolean }[]>();
  for (const r of t.data ?? []) {
    const l = perM.get(r.matrimonio_id) ?? [];
    l.push(r);
    perM.set(r.matrimonio_id, l);
  }
  const diff: NonNullable<EsitoOrari["diff"]> = [];
  for (const x of m.data ?? []) {
    const d = differenzeOrari(x, orariDaTimeline(perM.get(x.id) ?? [], x.data_inizio));
    if (d) diff.push({ id: x.id, codice_id: x.codice_id,
      attuali: Object.fromEntries(Object.keys(d).map((k) => [k, (x as Record<string, string | null>)[k]])),
      nuovi: d as Record<string, string | null> });
  }
  diff.sort((a, b) => a.codice_id.localeCompare(b.codice_id));
  if (form.get("azione") !== "scrivi") return { diff };
  for (const d of diff) {
    const r = await supabase.from("matrimonio").update(d.nuovi).eq("id", d.id);
    if (r.error) return { errore: `${d.codice_id}: ${r.error.message}`, diff };
  }
  return { diff, scritto: true };
}
