/** Matrimoni per anno e per mese, per la home: anno in corso e i due successivi (solo se ne hanno). */

export const MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];

/** Importi per voce (centesimi). Il video non c'è: è sempre di un collaboratore esterno. */
export type RigaAnno = { stato: string; data_inizio: string | null; importi: Record<string, number> };
export const TIPI = ["servizio", "extra", "secondo_operatore", "album"] as const;
export type Tipo = (typeof TIPI)[number];
export const NOME_TIPO: Record<Tipo, string> = { servizio: "Servizio", extra: "Extra", secondo_operatore: "Secondo operatore", album: "Album" };
/** Voce di importo → tipo: album e album genitori insieme; tutto il resto (photo booth, prematrimoniale, memory box, chiavette…) è extra. */
export function tipoVoce(voce: string): Tipo {
  if (voce === "servizio" || voce === "secondo_operatore") return voce;
  if (voce === "album" || voce === "album_genitori") return "album";
  return "extra";
}
export interface Anno {
  anno: number;
  confermati: number;
  preventivi: number;
  /** Somma degli importi dei confermati (centesimi), in totale e per tipo. */
  importi: number;
  perTipo: Record<Tipo, number>;
  /** Media del solo servizio, sui confermati che hanno un servizio; senzaServizio = confermati senza importo del servizio. */
  mediaServizio: number | null;
  senzaServizio: number;
  mesi: { confermati: number; preventivi: number }[];
}

const confermato = (s: string) => s.startsWith("wdg_") || s === "clo_completed";
const aperto = (s: string) => s === "qte_to_contact" || s === "qte_contatto" || s === "qte_quote";

export function perAnno(righe: RigaAnno[], annoCorrente: number): Anno[] {
  const anni: Anno[] = [0, 1, 2].map((k) => ({
    anno: annoCorrente + k, confermati: 0, preventivi: 0, importi: 0,
    perTipo: { servizio: 0, extra: 0, secondo_operatore: 0, album: 0 }, mediaServizio: null as number | null, senzaServizio: 0,
    mesi: Array.from({ length: 12 }, () => ({ confermati: 0, preventivi: 0 })),
  }));
  const serviti = new Map<number, number[]>();
  for (const r of righe) {
    if (!r.data_inizio) continue;
    const a = anni.find((x) => x.anno === Number(r.data_inizio!.slice(0, 4)));
    if (!a) continue;
    const m = a.mesi[Number(r.data_inizio.slice(5, 7)) - 1];
    if (confermato(r.stato)) {
      a.confermati++; m.confermati++;
      for (const [voce, imp] of Object.entries(r.importi)) { a.importi += imp; a.perTipo[tipoVoce(voce)] += imp; }
      if (r.importi.servizio > 0) serviti.set(a.anno, [...(serviti.get(a.anno) ?? []), r.importi.servizio]);
      else a.senzaServizio++;
    }
    else if (aperto(r.stato)) { a.preventivi++; m.preventivi++; }
  }
  for (const a of anni) {
    const v = serviti.get(a.anno) ?? [];
    a.mediaServizio = v.length ? Math.round(v.reduce((t, x) => t + x, 0) / v.length) : null;
  }
  // l'anno in corso sempre; i successivi solo se c'è almeno un Matrimonio
  return anni.filter((a, i) => i === 0 || a.confermati + a.preventivi > 0);
}
