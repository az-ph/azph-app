"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { statoAccesso, supabaseSessione } from "@/lib/supabase/sessione";
import { euroInCentesimi } from "@/lib/listino/motore";
import { profiloInstagram } from "@/lib/importa/foglio";
import type { Esito } from "../matrimoni/azioni";

const CATEGORIE = ["formula", "omaggio", "extra", "prewedding", "album", "replica", "video-base", "video", "duo"] as const;
const testo = (max: number) => z.string().trim().max(max).optional().default("");
const vuotoNull = (s: string) => (s === "" ? null : s);
const spunta = z.preprocess((v) => v === "on" || v === "true", z.boolean());
const idOpz = z.string().uuid().or(z.literal("")).optional().default("");
const euro = z.string().trim().max(20).regex(/^[\d.,\s€]*$/).optional().default("");
const url = z.string().trim().max(500).refine((v) => v === "" || /^https:\/\/\S+$/.test(v), "Indirizzo non valido").optional().default("");

function campi(fd: FormData) {
  return Object.fromEntries([...fd.keys()].map((k) => [k, fd.get(k)]));
}
async function admin() {
  const a = await statoAccesso();
  return a.stato === "admin" ? await supabaseSessione() : null;
}
const aggiorna = () => revalidatePath("/admin/anagrafiche");

// ---------- Listino ----------

const Voce = z.object({
  id: idOpz,
  codice: z.string().trim().toLowerCase().regex(/^[a-z0-9][a-z0-9_-]{0,39}$/, "Codice: lettere minuscole, numeri, - e _"),
  categoria: z.enum(CATEGORIE),
  voce: z.string().trim().min(1).max(160),
  descrizione: testo(4000), prezzo: euro, prezzo_barrato: euro,
  gruppo: testo(60), collegata_a: testo(200), solo_se: testo(200), riepilogo: testo(60), collaboratore: testo(60),
  ordine: z.coerce.number().int().min(0).max(100000),
  attiva: spunta, nota_privata: spunta,
});

/** Una voce del listino. I prezzi fissati dei Matrimoni già preventivati non cambiano. */
export async function salvaVoce(_: Esito, fd: FormData): Promise<Esito> {
  const supabase = await admin();
  if (!supabase) return { errore: "Accesso non valido." };
  const d = Voce.safeParse(campi(fd));
  if (!d.success) return { errore: d.error.issues[0]?.message ?? "Dati non validi." };
  const v = d.data;
  const riga = {
    codice: v.codice, categoria: v.categoria, voce: v.voce, descrizione: vuotoNull(v.descrizione),
    prezzo: v.prezzo ? euroInCentesimi(v.prezzo) : 0, prezzo_barrato: v.prezzo_barrato ? euroInCentesimi(v.prezzo_barrato) : null,
    gruppo: vuotoNull(v.gruppo), collegata_a: vuotoNull(v.collegata_a.replace(/\s/g, "")), solo_se: vuotoNull(v.solo_se),
    riepilogo: vuotoNull(v.riepilogo), collaboratore: vuotoNull(v.collaboratore), ordine: v.ordine,
    attiva: v.attiva, nota_privata: v.nota_privata,
  };
  // I codici collegati devono esistere
  if (riga.collegata_a) {
    const codici = riga.collegata_a.split(",").filter(Boolean);
    const { data } = await supabase.from("voce_listino").select("codice").in("codice", codici);
    const mancanti = codici.filter((c) => !(data ?? []).some((x) => x.codice === c));
    if (mancanti.length) return { errore: `Collegata a: codice inesistente (${mancanti.join(", ")}).` };
  }
  const r = v.id
    ? await supabase.from("voce_listino").update(riga).eq("id", v.id)
    : await supabase.from("voce_listino").insert(riga);
  if (r.error) return { errore: r.error.code === "23505" ? "Esiste già una voce con questo codice." : "Voce non salvata." };
  aggiorna();
  return { ok: true };
}

// ---------- Location ----------

const Location = z.object({
  id: idOpz,
  nome: z.string().trim().min(2).max(120),
  comune: testo(80),
  provincia: z.string().trim().toUpperCase().regex(/^([A-Z]{2})?$/, "Provincia: 2 lettere").optional().default(""),
  galleria_url: url, copertina_url: url,
  tipo: z.enum(["location", "chiesa", "altro"]).optional().default("location"),
  indirizzo: testo(200), maps_url: url,
  elimina: spunta,
});

export async function salvaLocation(_: Esito, fd: FormData): Promise<Esito> {
  const supabase = await admin();
  if (!supabase) return { errore: "Accesso non valido." };
  const d = Location.safeParse(campi(fd));
  if (!d.success) return { errore: d.error.issues[0]?.message ?? "Dati non validi." };
  const l = d.data;
  if (l.elimina && l.id) {
    const { count } = await supabase.from("matrimonio").select("id", { count: "exact", head: true }).eq("location_id", l.id);
    if (count) return { errore: `Non si elimina: è usata in ${count} Matrimoni.` };
    const r = await supabase.from("location").delete().eq("id", l.id);
    if (r.error) return { errore: "Location non eliminata." };
    aggiorna();
    return { ok: true };
  }
  const riga = { nome: l.nome, comune: vuotoNull(l.comune), provincia: vuotoNull(l.provincia), galleria_url: vuotoNull(l.galleria_url), copertina_url: vuotoNull(l.copertina_url),
    tipo: l.tipo, indirizzo: vuotoNull(l.indirizzo), maps_url: vuotoNull(l.maps_url) };
  if (!l.id) {
    const { data: esiste } = await supabase.from("location").select("id").ilike("nome", l.nome.replace(/[%_\\]/g, "\\$&")).limit(1).maybeSingle();
    if (esiste) return { errore: "Esiste già una location con questo nome." };
  }
  const r = l.id ? await supabase.from("location").update(riga).eq("id", l.id) : await supabase.from("location").insert(riga);
  if (r.error) return { errore: "Location non salvata." };
  aggiorna();
  return { ok: true };
}

// ---------- Fornitori ----------

const Fornitore = z.object({
  id: idOpz,
  nome: z.string().trim().min(2).max(120),
  categoria: testo(60), instagram: testo(200), sito: url,
  elimina: spunta,
});

export async function salvaFornitore(_: Esito, fd: FormData): Promise<Esito> {
  const supabase = await admin();
  if (!supabase) return { errore: "Accesso non valido." };
  const d = Fornitore.safeParse(campi(fd));
  if (!d.success) return { errore: d.error.issues[0]?.message ?? "Dati non validi." };
  const f = d.data;
  if (f.elimina && f.id) {
    const { count } = await supabase.from("matrimonio_fornitore").select("fornitore_id", { count: "exact", head: true }).eq("fornitore_id", f.id);
    if (count) return { errore: `Non si elimina: è nei fornitori di ${count} Matrimoni.` };
    const r = await supabase.from("fornitore").delete().eq("id", f.id);
    if (r.error) return { errore: "Fornitore non eliminato." };
    aggiorna();
    return { ok: true };
  }
  const instagram = f.instagram ? profiloInstagram(f.instagram) : null;
  if (f.instagram && !instagram) return { errore: "Instagram: scrivi il profilo (es. @nome) o l'indirizzo." };
  const riga = { nome: f.nome, categoria: vuotoNull(f.categoria), instagram, sito: vuotoNull(f.sito) };
  if (!f.id) {
    const { data: esiste } = await supabase.from("fornitore").select("id").ilike("nome", f.nome.replace(/[%_\\]/g, "\\$&")).limit(1).maybeSingle();
    if (esiste) return { errore: "Esiste già un fornitore con questo nome." };
  }
  const r = f.id ? await supabase.from("fornitore").update(riga).eq("id", f.id) : await supabase.from("fornitore").insert(riga);
  if (r.error) return { errore: "Fornitore non salvato." };
  aggiorna();
  return { ok: true };
}
