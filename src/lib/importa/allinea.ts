/**
 * "Aggiorna dal foglio": confronto tra il foglio Matrimoni e l'app, senza cancellare niente.
 * Scrive solo ciò che manca nell'app (slug dei vecchi link, date di consegna e proposta album)
 * e restituisce le differenze da sistemare a mano.
 */

export interface DaFoglio {
  codice_id: string;
  stato: string;
  data_inizio: string | null;
  codice_legacy: string | null;
  legacy_slug: string | null;
  legacy_scade_il: string | null;
  foto_consegnate_il: string | null;
  album_proposto_il: string | null;
}

export interface InApp {
  id: string;
  codice_id: string;
  stato: string;
  data_inizio: string | null;
  foto_consegnate_il: string | null;
  album_proposto_il: string | null;
  esempio: boolean;
}

export interface Legacy { codice4: string; matrimonio_id: string; slug: string | null }

export interface Piano {
  /** Voci del listino presenti nel foglio e mancanti nell'app (si aggiungono, quelle esistenti non si toccano). */
  vociNuove: Record<string, unknown>[];
  /** Voci esistenti con testi, prezzi o regole diversi dal foglio: si aggiornano solo i campi cambiati. */
  vociModificate: { codice: string; campi: Record<string, unknown> }[];
  legacyNuovi: { codice4: string; matrimonio_id: string; slug: string; scade_il: string | null }[];
  legacySlug: { codice4: string; slug: string }[];
  date: { id: string; codice_id: string; agg: Partial<Pick<InApp, "foto_consegnate_il" | "album_proposto_il">> }[];
  differenze: { codice_id: string; cosa: string; foglio: string; app: string }[];
  soloFoglio: string[];
  soloApp: string[];
}

/** Campi del listino che il foglio governa (l'ordine e il collaboratore no). */
export const CAMPI_LISTINO = ["voce", "descrizione", "prezzo", "prezzo_barrato", "gruppo", "collegata_a", "solo_se", "riepilogo", "attiva"] as const;

/** Stati dell'app che sul foglio non esistono e corrispondono a uno del foglio. */
const EQUIVALENTI: Record<string, string[]> = {
  qte_contatto: ["qte_to_contact", "qte_quote"],
};

export function pianoAllineamento(
  foglio: DaFoglio[], app: InApp[], legacy: Legacy[],
  listino: { foglio: Record<string, unknown>[]; app: (string | Record<string, unknown>)[] } = { foglio: [], app: [] },
): Piano {
  const perCodice = new Map(app.map((m) => [m.codice_id, m]));
  const perCodice4 = new Map(legacy.map((l) => [l.codice4, l]));
  const slugUsati = new Set(legacy.map((l) => l.slug).filter(Boolean));
  const vociApp = new Map(listino.app.map((v) => (typeof v === "string" ? [v, null] : [String(v.codice), v])));
  const piano: Piano = { vociNuove: listino.foglio.filter((v) => !vociApp.has(String(v.codice))), vociModificate: [], legacyNuovi: [], legacySlug: [], date: [], differenze: [], soloFoglio: [], soloApp: [] };

  for (const v of listino.foglio) {
    const a = vociApp.get(String(v.codice));
    if (!a) continue;
    const campi: Record<string, unknown> = {};
    for (const k of CAMPI_LISTINO) {
      // i collegamenti nel database sono senza spazi ("alb-prm,alb-std")
      const norma = (x: unknown) => (k === "collegata_a" && typeof x === "string" ? x.replace(/\s/g, "") || null : x ?? null);
      const nuovo = norma(v[k]), vecchio = norma(a[k]);
      if (nuovo !== vecchio) campi[k] = nuovo;
    }
    if (Object.keys(campi).length) piano.vociModificate.push({ codice: String(v.codice), campi });
  }

  for (const f of foglio) {
    const m = perCodice.get(f.codice_id);
    if (!m) { piano.soloFoglio.push(f.codice_id); continue; }

    if (f.codice_legacy && f.legacy_slug && !slugUsati.has(f.legacy_slug)) {
      const c4 = f.codice_legacy.toLowerCase();
      const l = perCodice4.get(c4);
      if (!l) {
        piano.legacyNuovi.push({ codice4: c4, matrimonio_id: m.id, slug: f.legacy_slug, scade_il: f.legacy_scade_il });
        slugUsati.add(f.legacy_slug);
      } else if (!l.slug && l.matrimonio_id === m.id) {
        piano.legacySlug.push({ codice4: c4, slug: f.legacy_slug });
        slugUsati.add(f.legacy_slug);
      }
    }

    const agg: Partial<Pick<InApp, "foto_consegnate_il" | "album_proposto_il">> = {};
    if (f.foto_consegnate_il && !m.foto_consegnate_il) agg.foto_consegnate_il = f.foto_consegnate_il;
    if (f.album_proposto_il && !m.album_proposto_il) agg.album_proposto_il = f.album_proposto_il;
    if (Object.keys(agg).length) piano.date.push({ id: m.id, codice_id: m.codice_id, agg });

    if (f.stato !== m.stato && !(EQUIVALENTI[m.stato] ?? []).includes(f.stato)) {
      piano.differenze.push({ codice_id: m.codice_id, cosa: "stato", foglio: f.stato, app: m.stato });
    }
    if ((f.data_inizio ?? "") !== (m.data_inizio ?? "")) {
      piano.differenze.push({ codice_id: m.codice_id, cosa: "data", foglio: f.data_inizio ?? "—", app: m.data_inizio ?? "—" });
    }
  }
  const nelFoglio = new Set(foglio.map((f) => f.codice_id));
  piano.soloApp = app.filter((m) => !m.esempio && !nelFoglio.has(m.codice_id)).map((m) => m.codice_id);
  return piano;
}
