import "server-only";
import { supabaseServizio } from "@/lib/supabase/server";
import { applicaFissato } from "@/lib/listino/fissato";
import { voceRidotta, type VoceListino, type Categoria, type Preventivo, type ConfigRidotta } from "@/lib/listino/motore";
import { componiPagina, type RigheGrezze, type DatiPagina } from "./componi";

export const BUCKET_ALBUM = "album-anteprime";

/** Il token deve avere la forma giusta prima ancora di toccare il database. */
export const TOKEN_VALIDO = /^[0-9A-Za-z]{22,64}$/;

export async function matrimonioDaToken(token: string): Promise<string | null> {
  if (!TOKEN_VALIDO.test(token)) return null;
  const db = supabaseServizio();
  const { data } = await db.from("link_sposi").select("matrimonio_id")
    .eq("token", token).is("revocato_il", null).maybeSingle();
  return data?.matrimonio_id ?? null;
}

/**
 * Tutto ciò che serve alla pagina Sposi di UN matrimonio. Solo campi elencati:
 * mai note_private, righe di timeline private, dati di altri matrimoni o impostazioni interne.
 */
export async function caricaPagina(mid: string): Promise<{
  pagina: DatiPagina;
  /** Solo lato server: serve a calcolare l'offerta. */
  calcolo: {
    listino: VoceListino[]; preventivo: Preventivo | null; preventivoId: string | null;
    /** Presenza ridotta, se il preventivo la propone e il listino ha la voce. */
    ridotta: ConfigRidotta | null;
  };
}> {
  const db = supabaseServizio();
  const [m, sposi, prev, listino, timeline, importi, pagamenti, blocchi, imp, contratto, album, luoghi] = await Promise.all([
    db.from("matrimonio").select(
      "id, codice_id, stato, data_inizio, data_fine, preparativi, galleria_url, copertina_url, link_upyourshoot, pagina_congiunta, foto_consegnate_il, " +
      "location:location_id ( nome, comune, provincia, galleria_url, copertina_url ), " +
      "formula:formula_id ( codice ), videomaker:videomaker_id ( codice, nome )",
    ).eq("id", mid).single(),
    db.from("sposo").select("ordine, nome, telefono, email, codice_fiscale, indirizzo, indirizzo_preparativi, consenso_promo")
      .eq("matrimonio_id", mid).order("ordine"),
    db.from("preventivo").select("id, versione, opzioni, prezzi_speciali, preselezione, scelte, inviato_il, confermato_il, righe_confermate, listino_fissato")
      .eq("matrimonio_id", mid).order("versione", { ascending: false }).limit(1).maybeSingle(),
    db.from("voce_listino").select("codice, categoria, voce, descrizione, prezzo, prezzo_barrato, gruppo, collegata_a, solo_se, riepilogo, collaboratore, attiva")
      .order("ordine"),
    db.from("timeline").select("giorno, ora, fase, luogo, nota, nota_riservata, nota_privata, ordine")
      .eq("matrimonio_id", mid).eq("nota_privata", false).order("giorno").order("ordine"),
    db.from("importo").select("voce, importo").eq("matrimonio_id", mid),
    db.from("pagamento").select("tipo, importo, scadenza, pagato_il").eq("matrimonio_id", mid).order("scadenza"),
    db.from("blocco_pagina").select("chiave, ordine, quando, dati").order("ordine"),
    db.from("impostazioni").select("marchio, zone, url_recensioni, condizioni_pagamento").single(),
    db.from("contratto_versione").select("id, testo").order("valido_dal", { ascending: false }).limit(1).maybeSingle(),
    db.from("album").select("tipo, selezione_il, copertina, copertina_nota, note_sposi, anteprima_path, anteprima_nome, anteprima_il, approvato_il, modifiche_il, note_modifiche, scelto_il, scelta")
      .eq("matrimonio_id", mid).maybeSingle(),
    db.from("location").select("nome, comune, indirizzo, maps_url").or("indirizzo.not.is.null,maps_url.not.is.null"),
  ]);
  if (m.error || !m.data) throw new Error("Matrimonio non trovato");
  // Prezzi fissati del Matrimonio (se ci sono) al posto di quelli del listino di oggi.
  const fissato = (prev.data as { listino_fissato?: unknown } | null)?.listino_fissato;
  const righeListino = fissato ? applicaFissato(listino.data ?? [], fissato) : (listino.data ?? []).filter((r) => r.attiva);

  const pagina = componiPagina({
    matrimonio: m.data as unknown as RigheGrezze["matrimonio"],
    sposi: sposi.data ?? [],
    preventivo: prev.data,
    listino: righeListino,
    timeline: timeline.data ?? [],
    luoghi: luoghi.data ?? [],
    importi: importi.data ?? [],
    pagamenti: pagamenti.data ?? [],
    blocchi: blocchi.data ?? [],
    impostazioni: imp.data,
    contratto: contratto.data,
    album: album.data as RigheGrezze["album"],
  });
  // Anteprima dell'album: link temporaneo allo spazio privato, solo per questo Matrimonio.
  const percorso = album.data?.anteprima_path;
  if (pagina.album?.anteprimaIl && percorso?.startsWith(`${mid}/`)) {
    const { data: firmato } = await db.storage.from(BUCKET_ALBUM).createSignedUrl(percorso, 60 * 60);
    pagina.album.anteprimaUrl = firmato?.signedUrl ?? "";
    // Per scaricarla con un nome leggibile; nel nome niente dati degli Sposi (finisce nell'indirizzo).
    const [a, m2, g] = pagina.album.anteprimaIl.slice(0, 10).split("-");
    const est = percorso.split(".").pop() ?? "pdf";
    const nome = `${(pagina.marchio.nome as string | undefined) ?? "Album"} - Bozza album ${g}.${m2}.${a}.${est}`;
    const { data: scarica } = await db.storage.from(BUCKET_ALBUM).createSignedUrl(percorso, 60 * 60, { download: nome });
    pagina.album.anteprimaScarica = scarica?.signedUrl ?? "";
  }
  const riga = m.data as unknown as RigheGrezze["matrimonio"];
  const listinoV = listinoDaRighe(righeListino);
  const preventivo = prev.data ? preventivoDaRiga(prev.data, riga.formula?.codice, riga.pagina_congiunta) : null;
  const br = pagina.blocchi.find((b) => b.chiave === "servizio-ridotto");
  const cfg = br?.codice ? { codice: br.codice, consente: br.consente ?? [] } : null;
  return {
    pagina,
    calcolo: {
      listino: listinoV,
      preventivo,
      preventivoId: prev.data?.id ?? null,
      ridotta: preventivo && voceRidotta(listinoV, preventivo, cfg) ? cfg : null,
    },
  };
}

/** Tracciamento interno: nessun IP, nessun cookie. */
export async function registraEvento(mid: string, tipo: "apertura" | "selezione" | "deselezione", dettaglio: object = {}) {
  await supabaseServizio().from("evento_pagina").insert({ matrimonio_id: mid, tipo, dettaglio });
}

export function listinoDaRighe(righe: RigheGrezze["listino"]): VoceListino[] {
  return righe.map((r) => ({
    codice: r.codice, categoria: r.categoria as Categoria, voce: r.voce, descrizione: r.descrizione ?? undefined,
    prezzo: r.prezzo, prezzoBarrato: r.prezzo_barrato ?? undefined, gruppo: r.gruppo ?? undefined,
    collegataA: r.collegata_a ?? undefined, soloSe: r.solo_se ?? undefined, riepilogo: r.riepilogo ?? undefined,
    collaboratore: r.collaboratore ?? undefined, attiva: r.attiva,
  }));
}

export function preventivoDaRiga(p: NonNullable<RigheGrezze["preventivo"]>, formula: string | undefined, congiunta: boolean): Preventivo {
  return {
    formula,
    opzioni: (p.opzioni ?? {}) as Preventivo["opzioni"],
    prezziSpeciali: (p.prezzi_speciali ?? {}) as Record<string, number>,
    paginaCongiunta: congiunta,
  };
}
