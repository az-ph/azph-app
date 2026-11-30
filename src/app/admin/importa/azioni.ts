"use server";

import { leggiWorkbook, type Resoconto } from "@/lib/importa/foglio";
import { statoAccesso, supabaseSessione } from "@/lib/supabase/sessione";
import { ISTANZA_AZPH } from "../../../../istanze/azph";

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
  const [app, legacy, voci] = await Promise.all([
    supabase.from("matrimonio").select("id, codice_id, stato, data_inizio, foto_consegnate_il, album_proposto_il, esempio").is("anonimizzato_il", null),
    supabase.from("codice_legacy").select("codice4, matrimonio_id, slug"),
    supabase.from("voce_listino").select("codice, ordine, voce, descrizione, prezzo, prezzo_barrato, gruppo, collegata_a, solo_se, riepilogo, attiva"),
  ]);
  if (app.error || legacy.error || voci.error) return { errore: "Lettura dei dati dell'app non riuscita." };

  const { pianoAllineamento } = await import("@/lib/importa/allinea");
  const piano = pianoAllineamento(letto.dati.matrimoni as never, (app.data ?? []) as never, legacy.data ?? [],
    { foglio: letto.dati.listino, app: (voci.data ?? []) as Record<string, unknown>[] });
  if (form.get("azione") !== "scrivi") return { piano, prova: true };

  // Voci nuove del listino: prima le voci, poi i collegamenti (che possono riferirsi a voci appena aggiunte).
  const ultimo = Math.max(0, ...(voci.data ?? []).map((v) => v.ordine ?? 0));
  for (const [i, v] of piano.vociNuove.entries()) {
    const riga = { ...(v as Record<string, unknown>), collegata_a: null, ordine: ultimo + 1 + i };
    const r = await supabase.from("voce_listino").insert(riga);
    if (r.error) return { errore: `Listino ${String(v.codice)}: ${r.error.message}`, piano };
  }
  for (const v of piano.vociNuove) {
    if (!v.collegata_a) continue;
    const r = await supabase.from("voce_listino").update({ collegata_a: v.collegata_a }).eq("codice", String(v.codice));
    if (r.error) return { errore: `Listino ${String(v.codice)}: ${r.error.message}`, piano };
  }
  for (const v of piano.vociModificate) {
    const r = await supabase.from("voce_listino").update(v.campi).eq("codice", v.codice);
    if (r.error) return { errore: `Listino ${v.codice}: ${r.error.message}`, piano };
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
  return { piano, scritto: true };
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
