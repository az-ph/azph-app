"use server";

import { luogoEsistente } from "@/lib/admin/luoghi";
import { z } from "zod";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { istanteDaRoma } from "@/lib/admin/ora-roma";
import { sincronizzaKickoff } from "@/lib/admin/kickoff";
import { STATI_RECENSIONE } from "@/lib/admin/carica-oggi";
import { entroPoco, sincronizzaMatrimonio, sincronizzaTutti } from "@/lib/admin/sincronizza-calendario";
import { supabaseSessione } from "@/lib/supabase/sessione";
import { euroInCentesimi } from "@/lib/listino/motore";
import { orariDaTimeline } from "@/lib/admin/orari";
import { fissaListino } from "@/lib/listino/fissato";
import { daEditor } from "@/lib/admin/timeline";
import { luogoNoto } from "@/lib/mappe";
import { STATI, nuovoToken } from "@/lib/admin/stati";
import { aPagine } from "@/lib/supabase/pagine";
import { aggiornaPreparativi } from "@/lib/admin/preparativi";
import { indirizzoValido, unisciIndirizzo } from "@/lib/sposi/indirizzo";
import { chiaveNome } from "@/lib/admin/fornitori";
import { profiloInstagram } from "@/lib/importa/foglio";

export type Esito = { ok?: boolean; errore?: string } | null;

const testo = (max: number) => z.string().trim().max(max).optional().default("");
const data = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).or(z.literal("")).optional().default("");
const ora = z.string().regex(/^\d{2}:\d{2}$/).or(z.literal("")).optional().default("");
const uuid = z.string().uuid().or(z.literal("")).optional().default("");
/** location_id può essere "nuova": si crea dai campi nuova_location_* */
const idLocation = z.string().uuid().or(z.literal("")).or(z.literal("nuova")).optional().default("");
const NuovaLocation = z.object({
  nome: z.string().trim().min(2).max(120),
  comune: z.string().trim().max(80).optional().default(""),
  provincia: z.string().trim().toUpperCase().regex(/^([A-Z]{2})?$/).optional().default(""),
});

/** Restituisce l'id della location: quello scelto, oppure quello della nuova location appena creata. */
async function locationDa(fd: FormData, scelta: string, supabase: Awaited<ReturnType<typeof supabaseSessione>>): Promise<{ id: string | null; errore?: string }> {
  if (scelta !== "nuova") return { id: scelta || null };
  const n = NuovaLocation.safeParse({ nome: fd.get("nuova_location_nome") ?? "", comune: fd.get("nuova_location_comune") ?? "", provincia: fd.get("nuova_location_provincia") ?? "" });
  if (!n.success) return { id: null, errore: "Nuova location: serve il nome; la provincia sono 2 lettere." };
  const esiste = await luogoEsistente(supabase, n.data.nome, n.data.comune);
  if (esiste) return { id: esiste };
  const { data, error } = await supabase.from("location").insert({ nome: n.data.nome, comune: n.data.comune || null, provincia: n.data.provincia || null }).select("id").single();
  if (error || !data) return { id: null, errore: "Nuova location non salvata." };
  return { id: data.id };
}
const spunta = z.preprocess((v) => v === "on" || v === "true", z.boolean());
const stato = z.enum(STATI.map((s) => s.valore) as [string, ...string[]]);

function campi(fd: FormData) {
  return Object.fromEntries([...fd.keys()].map((k) => [k, fd.get(k)]));
}

// ---------- Nuovo Matrimonio ----------

const Nuovo = z.object({
  data_inizio: data, ora_inizio: ora, location_id: idLocation, formula_id: uuid,
  fonte: z.string().trim().max(20).regex(/^[\w .-]*$/).optional().default(""),
  stato, note_private: testo(4000),
  nome1: testo(120), telefono1: testo(40), email1: testo(160),
  nome2: testo(120), telefono2: testo(40), email2: testo(160),
});

export async function creaMatrimonio(_: Esito, fd: FormData): Promise<Esito> {
  const d = Nuovo.safeParse(campi(fd));
  if (!d.success) return { errore: "Controlla i campi: data gg/mm/aaaa, ora hh:mm." };
  const v = d.data;
  if (!v.nome1 && !v.nome2) return { errore: "Serve almeno il nome di uno degli Sposi." };
  const supabase = await supabaseSessione();
  const loc = await locationDa(fd, v.location_id, supabase);
  if (loc.errore) return { errore: loc.errore };
  v.location_id = loc.id ?? "";
  const { data: id, error } = await supabase.rpc("admin_nuovo_matrimonio", {
    dati: {
      ...v, preparativi: true, token: nuovoToken(), // previsti di default: li conferma la timeline
      sposi: [
        { ordine: 1, nome: v.nome1, telefono: v.telefono1, email: v.email1 },
        { ordine: 2, nome: v.nome2, telefono: v.telefono2, email: v.email2 },
      ],
    },
  });
  if (error || !id) return { errore: "Non sono riuscito a creare il Matrimonio: " + (error?.message ?? "") };
  await entroPoco(sincronizzaMatrimonio(supabase, id as string, await baseUrl()));
  redirect(`/admin/matrimoni/${id}?tab=preventivo`);
}

// ---------- Dati del Matrimonio e degli Sposi ----------

const Dati = z.object({
  id: z.string().uuid(), stato, data_inizio: data, data_fine: data, ora_inizio: ora, ora_fine: ora,
  location_id: idLocation, videomaker_id: uuid,
  fonte: z.string().trim().max(20).regex(/^[\w .-]*$/).optional().default(""),
  note_private: testo(4000),
  galleria_url: testo(2000), copertina_url: testo(500),
  foto_consegnate_il: data,
  memory_box_consegnata: z.literal("1").optional(), memory_box_consegnata_il: data,
  recensione: z.enum(["", "richiesta", "fatta", "salta"]).optional(),
  link_upyourshoot: z.string().trim().max(500).regex(/^(https:\/\/\S+)?$/, "Galleria UpYourShoot: serve un indirizzo https").optional().default(""),
  kickoff_il: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/).or(z.literal("")).optional().default(""),
});
const SposoForm = z.object({
  nome: testo(120), telefono: testo(40), email: testo(160), codice_fiscale: testo(16),
  indirizzo: testo(300), indirizzo_preparativi: testo(300), instagram: testo(200),
});

const parteIndirizzo = (fd: FormData, nome: string) => ({
  via: String(fd.get(`${nome}_via`) ?? ""), cap: String(fd.get(`${nome}_cap`) ?? ""),
  loc: String(fd.get(`${nome}_loc`) ?? ""), prov: String(fd.get(`${nome}_prov`) ?? ""),
});
/** Le quattro caselle tornano un testo unico ("Via Roma 1 - 46100 Mantova MN"); un vecchio indirizzo solo nella via resta com'è. */
function indirizzoDaCampi(fd: FormData, nome: string): string {
  const i = parteIndirizzo(fd, nome);
  return !i.cap.trim() && !i.loc.trim() && !i.prov ? i.via.trim() : unisciIndirizzo(i);
}
function indirizzoCampiValido(fd: FormData, nome: string): boolean {
  const i = parteIndirizzo(fd, nome);
  return (!i.cap.trim() && !i.loc.trim() && !i.prov) || indirizzoValido(i);
}

export async function salvaDati(_: Esito, fd: FormData): Promise<Esito> {
  const d = Dati.safeParse(campi(fd));
  if (!d.success) return { errore: "Controlla date (gg/mm/aaaa) e orari (hh:mm)." };
  const v = d.data;
  const sposi = [1, 2].map((o) => SposoForm.safeParse(Object.fromEntries(
    ["nome", "telefono", "email", "codice_fiscale", "instagram"].map((k) => [k, fd.get(`s${o}_${k}`) ?? ""])
      .concat((["indirizzo", "indirizzo_preparativi"] as const).map((k) => [k, indirizzoDaCampi(fd, `s${o}_${k}`)])),
  )));
  const incompleti = [1, 2].flatMap((o) => (["indirizzo", "indirizzo_preparativi"] as const)
    .filter((k) => !indirizzoCampiValido(fd, `s${o}_${k}`)).map((k) => `Sposa/o ${o}: ${k === "indirizzo" ? "residenza" : "preparativi"}`));
  if (incompleti.length) return { errore: `Indirizzo incompleto (via, CAP di 5 cifre, località, provincia): ${incompleti.join(", ")}.` };
  if (sposi.some((s) => !s.success)) return { errore: "Controlla i dati degli Sposi (codice fiscale: 16 caratteri)." };
  if (sposi.some((s) => s.data!.instagram && !profiloInstagram(s.data!.instagram))) return { errore: "Instagram degli Sposi: scrivi il profilo (es. @nome) o l'indirizzo." };

  const supabase = await supabaseSessione();
  const loc = await locationDa(fd, v.location_id, supabase);
  if (loc.errore) return { errore: loc.errore };
  v.location_id = loc.id ?? "";
  // Memory box e recensione: si tengono le date già segnate, si mette oggi se mancano.
  const prima = await supabase.from("matrimonio").select("stato, recensione_chiesta_il, recensione_il").eq("id", v.id).maybeSingle();
  const oggiIso = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" });
  // Uscendo da Lightroom le foto sono consegnate: se la data manca, oggi.
  if (!v.foto_consegnate_il && prima.data?.stato === "wdg_lightroom" && STATI_RECENSIONE.includes(v.stato)) v.foto_consegnate_il = oggiIso;
  const mb = !!v.memory_box_consegnata || !!v.memory_box_consegnata_il;
  const rec = v.recensione === undefined ? {} : {
    recensione_ricevuta: v.recensione === "fatta",
    recensione_il: v.recensione === "fatta" ? prima.data?.recensione_il ?? oggiIso : null,
    recensione_saltata: v.recensione === "salta",
    recensione_chiesta_il: v.recensione === "" ? null : v.recensione === "richiesta" ? prima.data?.recensione_chiesta_il ?? oggiIso : prima.data?.recensione_chiesta_il ?? null,
  };
  const { error } = await supabase.from("matrimonio").update({
    ...rec, memory_box_consegnata: mb, memory_box_consegnata_il: mb ? v.memory_box_consegnata_il || null : null,
    stato: v.stato, data_inizio: v.data_inizio || null, data_fine: v.data_fine || null,
    ora_inizio: v.ora_inizio || null, ora_fine: v.ora_fine || null, location_id: v.location_id || null,
    videomaker_id: v.videomaker_id || null, fonte: v.fonte || null, note_private: v.note_private || null,
    galleria_url: v.galleria_url || null, copertina_url: v.copertina_url || null, link_upyourshoot: v.link_upyourshoot || null, foto_consegnate_il: v.foto_consegnate_il || null, kickoff_il: v.kickoff_il ? istanteDaRoma(v.kickoff_il) : null,
  }).eq("id", v.id);
  if (error) return { errore: error.message };
  // Se la timeline ha gli orari, comanda lei (anche dopo un cambio di data).
  const tl = await supabase.from("timeline").select("giorno, ora, nota_privata").eq("matrimonio_id", v.id).order("giorno").order("ordine");
  const orari = orariDaTimeline(tl.data ?? [], v.data_inizio || null);
  if (orari) await supabase.from("matrimonio").update(orari).eq("id", v.id);

  for (const [i, s] of sposi.entries()) {
    const x = s.data!;
    const vuoto = Object.values(x).every((y) => !y);
    if (vuoto) continue;
    const { error: e } = await supabase.from("sposo").upsert({
      matrimonio_id: v.id, ordine: i + 1, nome: x.nome || null, telefono: x.telefono || null, email: x.email || null,
      codice_fiscale: x.codice_fiscale ? x.codice_fiscale.toUpperCase() : null,
      indirizzo: x.indirizzo || null, indirizzo_preparativi: x.indirizzo_preparativi || null,
      instagram: x.instagram ? profiloInstagram(x.instagram) : null,
      consenso_promo: fd.get(`s${i + 1}_consenso_promo`) === "on",
    }, { onConflict: "matrimonio_id,ordine" });
    if (e) return { errore: e.message };
  }
  await aggiornaPreparativi(supabase, v.id);
  revalidatePath(`/admin/matrimoni/${v.id}`);
  const b = await baseUrl();
  const avviso = [await entroPoco(sincronizzaKickoff(v.id, b)), await entroPoco(sincronizzaMatrimonio(supabase, v.id, b))].filter(Boolean).join(" ");
  if (avviso) return { ok: true, errore: avviso };
  return { ok: true };
}

// ---------- Preventivo ----------

const Prev = z.object({
  id: z.string().uuid(), matrimonio_id: z.string().uuid(), formula_id: uuid,
  proponi_video: spunta, proponi_prewedding: spunta, proponi_op2: spunta, proponi_op2_ibrido: spunta, proponi_ridotta: spunta, proponi_senza_preparativi: spunta,
  pagina_congiunta: spunta, esempio: spunta,
});

export async function salvaPreventivo(_: Esito, fd: FormData): Promise<Esito> {
  const d = Prev.safeParse(campi(fd));
  if (!d.success) return { errore: "Dati del preventivo non validi." };
  const v = d.data;
  if (v.proponi_ridotta && v.proponi_senza_preparativi) return { errore: "Proponi una sola alternativa: presenza ridotta oppure senza preparativi." };
  // Prezzi scontati dai box: "sconto__<codice>" (servizio = la formula). Vuoto = prezzo di listino.
  const sconti: Record<string, number | null> = {};
  for (const [k, val] of fd.entries()) {
    if (!k.startsWith("sconto__")) continue;
    const codice = k.slice(8).toLowerCase();
    if (!/^[\w-]{1,40}$/.test(codice)) continue;
    const t = String(val).trim();
    if (!t) { sconti[codice] = null; continue; }
    const n = euroInCentesimi(/^\d{1,3}(\.\d{3})+$/.test(t.replace(/[€\s]/g, "")) ? t.replace(/\./g, "") : t);
    if (!Number.isFinite(n) || n < 0) return { errore: `Prezzo scontato non valido per ${codice} (es. 1100 oppure 1100,50).` };
    sconti[codice] = n;
  }
  const preselezione = fd.getAll("preselezione").map(String).filter((c) => /^[\w-]{1,40}$/.test(c));

  const supabase = await supabaseSessione();
  const { data: p } = await supabase.from("preventivo").select("confermato_il, prezzi_speciali, listino_fissato").eq("id", v.id).single();
  if (p?.confermato_il) return { errore: "Il preventivo è già confermato: non si modifica più." };
  const prezzi = { ...((p?.prezzi_speciali ?? {}) as Record<string, number>) };
  for (const [k, n] of Object.entries(sconti)) { if (n === null) delete prezzi[k]; else prezzi[k] = n; }
  // Alla prima formula il preventivo copia i prezzi del listino: da lì restano fissi per questo Matrimonio.
  let fissato = p?.listino_fissato ?? null;
  if (!fissato && v.formula_id) {
    const l = await supabase.from("voce_listino").select("codice, prezzo, prezzo_barrato, attiva");
    if (l.error) return { errore: l.error.message };
    fissato = fissaListino(l.data ?? []);
  }

  const r1 = await supabase.from("matrimonio").update({ formula_id: v.formula_id || null, pagina_congiunta: v.pagina_congiunta, esempio: v.esempio }).eq("id", v.matrimonio_id);
  const r2 = await supabase.from("preventivo").update({
    opzioni: { proponi_video: v.proponi_video, proponi_prewedding: v.proponi_prewedding, proponi_op2: v.proponi_op2, proponi_op2_ibrido: v.proponi_op2_ibrido, proponi_ridotta: v.proponi_ridotta, proponi_senza_preparativi: v.proponi_senza_preparativi },
    prezzi_speciali: prezzi, preselezione, listino_fissato: fissato,
  }).eq("id", v.id);
  if (r1.error || r2.error) return { errore: (r1.error ?? r2.error)!.message };
  revalidatePath(`/admin/matrimoni/${v.matrimonio_id}`);
  return { ok: true };
}

/** Riallinea i prezzi fissati del Matrimonio al listino di oggi (solo prima della conferma). */
export async function riallineaListino(fd: FormData) {
  const id = z.string().uuid().parse(fd.get("id"));
  const mid = z.string().uuid().parse(fd.get("matrimonio_id"));
  const supabase = await supabaseSessione();
  const l = await supabase.from("voce_listino").select("codice, prezzo, prezzo_barrato, attiva");
  if (l.error) return;
  await supabase.from("preventivo").update({ listino_fissato: fissaListino(l.data ?? []) }).eq("id", id).is("confermato_il", null);
  revalidatePath(`/admin/matrimoni/${mid}`);
}

/** Segna il preventivo come inviato (data di oggi) e porta lo stato a "Preventivo". */
export async function segnaInviato(fd: FormData) {
  const id = z.string().uuid().parse(fd.get("id"));
  const mid = z.string().uuid().parse(fd.get("matrimonio_id"));
  const supabase = await supabaseSessione();
  await supabase.from("preventivo").update({ inviato_il: new Date().toISOString() }).eq("id", id);
  await supabase.from("matrimonio").update({ stato: "qte_quote" }).eq("id", mid).in("stato", ["qte_to_contact", "qte_contatto"]);
  await entroPoco(sincronizzaMatrimonio(supabase, mid, await baseUrl()));
  revalidatePath(`/admin/matrimoni/${mid}`);
}

/**
 * Preventivo confermato fuori dall'app (es. sulla vecchia pagina del foglio): data di conferma, righe e totale
 * dagli importi già inseriti, stato Confermato. Nessuna accettazione: il contratto resta tracciato dove è stato accettato.
 */
export async function confermaFuoriApp(_: Esito, fd: FormData): Promise<Esito> {
  const id = z.string().uuid().safeParse(fd.get("id"));
  const mid = z.string().uuid().safeParse(fd.get("matrimonio_id"));
  const quando = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).safeParse(fd.get("confermato_il"));
  const dove = z.enum(["foglio", "altro"]).safeParse(fd.get("dove"));
  if (!id.success || !mid.success || !quando.success || !dove.success) return { errore: "Serve la data della conferma." };
  const supabase = await supabaseSessione();
  const { data: imp } = await supabase.from("importo").select("voce, importo").eq("matrimonio_id", mid.data);
  if (!imp?.some((x) => x.importo > 0)) return { errore: "Prima inserisci gli importi confermati (scheda Pagamenti)." };
  const righe = imp.map((x) => ({ voce: NOMI_IMPORTO[x.voce] ?? x.voce, importo: x.importo }));
  const r = await supabase.from("preventivo").update({
    confermato_il: istanteDaRoma(`${quando.data}T12:00`), confermato_fuori: dove.data,
    righe_confermate: righe, totale: imp.reduce((t, x) => t + x.importo, 0),
  }).eq("id", id.data).eq("matrimonio_id", mid.data).is("confermato_il", null);
  if (r.error) return { errore: "Conferma non salvata." };
  await supabase.from("matrimonio").update({ stato: "wdg_confermato" }).eq("id", mid.data).like("stato", "qte_%");
  await entroPoco(sincronizzaMatrimonio(supabase, mid.data, await baseUrl()));
  revalidatePath(`/admin/matrimoni/${mid.data}`);
  return { ok: true };
}
const NOMI_IMPORTO: Record<string, string> = {
  servizio: "Servizio fotografico", prewedding: "Prematrimoniale", photo_booth: "Photo booth", secondo_operatore: "Secondo operatore",
  memory_box: "Memory box", album: "Album", album_genitori: "Album genitori", extra: "Extra",
};

/** Nuovo link Sposi: revoca quello attuale (chi ha il vecchio link non entra più). */
export async function rigeneraLink(fd: FormData) {
  const mid = z.string().uuid().parse(fd.get("matrimonio_id"));
  const supabase = await supabaseSessione();
  await supabase.from("link_sposi").update({ revocato_il: new Date().toISOString() }).eq("matrimonio_id", mid).is("revocato_il", null);
  await supabase.from("link_sposi").insert({ matrimonio_id: mid, token: nuovoToken() });
  revalidatePath(`/admin/matrimoni/${mid}`);
}

// ---------- Timeline ----------

const RigaEd = z.object({
  ora: z.string().regex(/^(\d{2}:\d{2})?$/), fase: z.string().max(300), luogo: z.string().max(300), nota: z.string().max(500), privata: z.boolean(),
});

export async function salvaTimeline(_: Esito, fd: FormData): Promise<Esito> {
  const mid = z.string().uuid().safeParse(fd.get("matrimonio_id"));
  let grezze: unknown;
  try { grezze = JSON.parse(String(fd.get("righe") ?? "[]")); } catch { grezze = null; }
  const lista = z.array(RigaEd).max(120).safeParse(grezze);
  if (!mid.success || !lista.success) return { errore: "Dati non validi." };
  const righe = daEditor(lista.data);
  const supabase = await supabaseSessione();
  const { error } = await supabase.rpc("admin_salva_timeline", { mid: mid.data, righe });
  if (error) return { errore: error.message };
  // Ora di inizio, ora di fine e data di fine seguono la timeline (come nel foglio).
  const m = await supabase.from("matrimonio").select("data_inizio").eq("id", mid.data).maybeSingle();
  const orari = orariDaTimeline(righe, m.data?.data_inizio ?? null);
  if (orari) {
    const agg = await supabase.from("matrimonio").update(orari).eq("id", mid.data);
    if (agg.error) return { errore: "Timeline salvata, ma orari non aggiornati: " + agg.error.message };
  }
  // Preparativi in timeline → preparativi previsti
  if (righe.some((r) => !r.nota_privata && /^\s*preparativi/i.test(r.fase))) {
    await supabase.from("matrimonio").update({ preparativi: true }).eq("id", mid.data).eq("preparativi", false);
  }
  await aggiornaPreparativi(supabase, mid.data);
  revalidatePath(`/admin/matrimoni/${mid.data}`);
  const avvisi: string[] = [];
  const noti = await supabase.from("location").select("nome, comune");
  const ignoti = [...new Set(righe.filter((r) => r.luogo).map((r) => r.luogo!))]
    .filter((l) => !/^(cas[ae]\b|tbd\b|location da definire|chiesa da definire)/i.test(l) && !luogoNoto(l, noti.data ?? []));
  if (ignoti.length) avvisi.push(`Salvata. Luoghi senza scheda in Anagrafiche (niente link Maps preciso): ${ignoti.join("; ")}.`);
  const cal = await entroPoco(sincronizzaMatrimonio(supabase, mid.data, await baseUrl()));
  if (cal) avvisi.push(cal);
  return avvisi.length ? { ok: true, errore: avvisi.join(" ") } : { ok: true };
}

// ---------- Fornitori del Matrimonio ----------

const RigaFornitore = z.object({ ruolo: z.string().trim().max(60), nome: z.string().trim().max(120), instagram: z.string().trim().max(200) });

export async function salvaFornitoriMatrimonio(_: Esito, fd: FormData): Promise<Esito> {
  const mid = z.string().uuid().safeParse(fd.get("matrimonio_id"));
  if (!mid.success) return { errore: "Dati non validi." };
  const [ruoli, nomi, profili] = (["ruolo", "nome", "instagram"] as const).map((k) => fd.getAll(k).map(String));
  if (nomi.length > 60) return { errore: "Troppe righe." };
  const righe = [];
  for (let i = 0; i < nomi.length; i++) {
    const r = RigaFornitore.safeParse({ ruolo: ruoli[i] ?? "", nome: nomi[i] ?? "", instagram: profili[i] ?? "" });
    if (!r.success) return { errore: `Riga ${i + 1}: testo troppo lungo.` };
    if (!r.data.nome && !r.data.ruolo) continue;
    if (!r.data.nome || !r.data.ruolo) return { errore: `Riga ${i + 1}: servono ruolo e nome.` };
    const ig = r.data.instagram ? profiloInstagram(r.data.instagram) : null;
    if (r.data.instagram && !ig) return { errore: `Riga ${i + 1}: profilo Instagram non valido.` };
    righe.push({ ...r.data, instagram: ig });
  }
  const ordiniSposi = fd.getAll("sposo_ordine").map(String), profiliSposi = fd.getAll("sposo_instagram").map(String);
  const sposi: { ordine: number; instagram: string | null }[] = [];
  for (const [i, o] of ordiniSposi.entries()) {
    const ordine = Number(o), t = (profiliSposi[i] ?? "").trim().slice(0, 200);
    if (ordine !== 1 && ordine !== 2) return { errore: "Dati non validi." };
    const ig = t ? profiloInstagram(t) : null;
    if (t && !ig) return { errore: "Instagram degli Sposi: scrivi il profilo (es. @nome)." };
    sposi.push({ ordine, instagram: ig });
  }
  const supabase = await supabaseSessione();
  for (const x of sposi) {
    const r = await supabase.from("sposo").update({ instagram: x.instagram }).eq("matrimonio_id", mid.data).eq("ordine", x.ordine);
    if (r.error) return { errore: "Profili degli Sposi non salvati." };
  }
  const anag = await aPagine<{ id: string; nome: string; instagram: string | null }>((da, a) =>
    supabase.from("fornitore").select("id, nome, instagram").order("id").range(da, a));
  if (anag.error) return { errore: "Lettura dei fornitori non riuscita." };
  const perNome = new Map<string, { id: string; instagram: string | null }>();
  for (const f of anag.data) if (!perNome.has(chiaveNome(f.nome))) perNome.set(chiaveNome(f.nome), f);

  const collegati: { matrimonio_id: string; fornitore_id: string; ruolo: string; ordine: number }[] = [];
  for (const r of righe) {
    let f = perNome.get(chiaveNome(r.nome));
    if (!f) {
      const nuovo = await supabase.from("fornitore").insert({ nome: r.nome, categoria: r.ruolo, instagram: r.instagram }).select("id, instagram").single();
      if (nuovo.error || !nuovo.data) return { errore: `${r.nome}: fornitore non salvato.` };
      f = nuovo.data;
      perNome.set(chiaveNome(r.nome), f);
    } else if (!f.instagram && r.instagram) {
      await supabase.from("fornitore").update({ instagram: r.instagram }).eq("id", f.id).is("instagram", null);
    }
    if (!collegati.some((c) => c.fornitore_id === f.id)) {
      collegati.push({ matrimonio_id: mid.data, fornitore_id: f.id, ruolo: r.ruolo, ordine: collegati.length });
    }
  }
  // Prima si scrivono i nuovi, poi si tolgono quelli non più in elenco: un errore non lascia l'elenco vuoto.
  if (collegati.length) {
    const up = await supabase.from("matrimonio_fornitore").upsert(collegati, { onConflict: "matrimonio_id,fornitore_id" });
    if (up.error) return { errore: "Fornitori non salvati: " + up.error.message };
  }
  let via = supabase.from("matrimonio_fornitore").delete().eq("matrimonio_id", mid.data);
  if (collegati.length) via = via.not("fornitore_id", "in", `(${collegati.map((c) => c.fornitore_id).join(",")})`);
  const del = await via;
  if (del.error) return { errore: "Fornitori salvati, ma quelli tolti sono ancora collegati." };
  revalidatePath(`/admin/matrimoni/${mid.data}`);
  return { ok: true };
}

// ---------- Pagamenti ----------

const TIPI_INCASSO = ["acconto", "saldo", "album", "altro"] as const;
const Incasso = z.object({
  matrimonio_id: z.string().uuid(),
  tipo: z.enum(TIPI_INCASSO),
  importo: z.string().trim().min(1),
  pagato_il: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  note: testo(300),
});

export async function registraIncasso(_: Esito, fd: FormData): Promise<Esito> {
  const d = Incasso.safeParse(campi(fd));
  if (!d.success) return { errore: "Servono rata, importo e data." };
  const v = d.data;
  // "1.200" è milleduecento (punto delle migliaia), non 1,20
  const grezzo = /^\d{1,3}(\.\d{3})+$/.test(v.importo.replace(/[€\s]/g, "")) ? v.importo.replace(/\./g, "") : v.importo;
  const centesimi = euroInCentesimi(grezzo);
  if (!Number.isFinite(centesimi) || centesimi <= 0) return { errore: "Importo non valido (es. 800 oppure 800,50)." };
  const supabase = await supabaseSessione();
  const { error } = await supabase.from("pagamento").insert({
    matrimonio_id: v.matrimonio_id, tipo: v.tipo, importo: centesimi, pagato_il: v.pagato_il, note: v.note || null,
  });
  if (error) return { errore: error.message };
  revalidatePath(`/admin/matrimoni/${v.matrimonio_id}`);
  return { ok: true };
}

export async function eliminaIncasso(fd: FormData) {
  const id = z.string().uuid().parse(fd.get("id"));
  const mid = z.string().uuid().parse(fd.get("matrimonio_id"));
  const supabase = await supabaseSessione();
  await supabase.from("pagamento").delete().eq("id", id).eq("matrimonio_id", mid);
  revalidatePath(`/admin/matrimoni/${mid}`);
}

// ---------- Data libera ----------

export async function verificaData(iso: string, escludi?: string) {
  const d = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).safeParse(iso);
  const e = z.string().uuid().optional().safeParse(escludi || undefined);
  if (!d.success || !e.success) return null;
  const { controllaData } = await import("@/lib/admin/data-libera");
  return controllaData(d.data, e.data);
}

// ---------- Kick-off ----------

export async function salvaKickoff(_: Esito, fd: FormData): Promise<Esito> {
  const mid = z.string().uuid().safeParse(fd.get("matrimonio_id"));
  const d = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/).safeParse(fd.get("kickoff_il"));
  if (!mid.success || !d.success) return { errore: "Scegli data e ora." };
  const supabase = await supabaseSessione();
  const { error } = await supabase.from("matrimonio").update({ kickoff_il: istanteDaRoma(d.data) }).eq("id", mid.data);
  if (error) return { errore: error.message };
  const avviso = await sincronizzaKickoff(mid.data, await baseUrl());
  revalidatePath("/admin");
  revalidatePath(`/admin/matrimoni/${mid.data}`);
  return avviso ? { ok: true, errore: avviso } : { ok: true };
}

async function baseUrl(): Promise<string> {
  const h = await headers();
  return process.env.URL || `https://${h.get("host") ?? ""}`;
}

// ---------- Calendario: tutti i Matrimoni ----------

export async function sincronizzaCalendario(dopo: string | null) {
  const d = z.string().uuid().nullable().safeParse(dopo);
  if (!d.success) return null;
  return sincronizzaTutti(await supabaseSessione(), await baseUrl(), d.data);
}

// ---------- Voci e importi (album aggiunto dopo, prezzi cambiati) ----------

const VOCI_IMPORTO = ["servizio", "prewedding", "photo_booth", "secondo_operatore", "memory_box", "album", "album_genitori", "extra"] as const;

function centesimiDa(testo: string): number | null {
  const t = testo.replace(/[€\s]/g, "");
  const grezzo = /^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(t) ? t.replace(/\./g, "") : t;
  const n = Number(grezzo.replace(",", "."));
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : null;
}

export async function salvaImporto(_: Esito, fd: FormData): Promise<Esito> {
  const mid = z.string().uuid().safeParse(fd.get("matrimonio_id"));
  const voce = z.enum(VOCI_IMPORTO).safeParse(fd.get("voce"));
  const importo = centesimiDa(String(fd.get("importo") ?? ""));
  if (!mid.success || !voce.success || importo == null) return { errore: "Servono voce e importo." };
  const supabase = await supabaseSessione();
  const { error } = importo === 0 && fd.get("togli") === "1"
    ? await supabase.from("importo").delete().eq("matrimonio_id", mid.data).eq("voce", voce.data)
    : await supabase.from("importo").upsert({ matrimonio_id: mid.data, voce: voce.data, importo }, { onConflict: "matrimonio_id,voce" });
  if (error) return { errore: error.message };
  revalidatePath(`/admin/matrimoni/${mid.data}`);
  revalidatePath("/admin");
  return { ok: true };
}

/** Oggi: proposta dell'album fatta fuori dall'app (o da non fare): esce dall'elenco. */
export async function segnaAlbumProposto(fd: FormData): Promise<void> {
  const id = z.string().uuid().safeParse(fd.get("matrimonio_id"));
  if (!id.success) return;
  const oggi = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" });
  await (await supabaseSessione()).from("matrimonio").update({ album_proposto_il: oggi }).eq("id", id.data);
  revalidatePath("/admin");
}

/** Oggi: recensione chiesta fuori dall'app, oppure già arrivata. */
export async function segnaRecensione(fd: FormData): Promise<void> {
  const id = z.string().uuid().safeParse(fd.get("matrimonio_id"));
  const cosa = z.enum(["chiesta", "arrivata", "salta"]).safeParse(fd.get("cosa"));
  if (!id.success || !cosa.success) return;
  const oggi = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" });
  await (await supabaseSessione()).from("matrimonio")
    .update(cosa.data === "chiesta" ? { recensione_chiesta_il: oggi } : cosa.data === "salta" ? { recensione_saltata: true }
      : { recensione_ricevuta: true, recensione_il: oggi, recensione_saltata: false }).eq("id", id.data);
  revalidatePath("/admin");
}
