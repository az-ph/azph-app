/** Matrimoni per anno e per mese, per la home: anno in corso e i due successivi (solo se ne hanno). */

export const MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];

export type RigaAnno = { stato: string; data_inizio: string | null; importo: number };
export interface Anno {
  anno: number;
  confermati: number;
  preventivi: number;
  /** Somma degli importi dei confermati (centesimi). */
  importi: number;
  mesi: { confermati: number; preventivi: number }[];
}

const confermato = (s: string) => s.startsWith("wdg_") || s === "clo_completed";
const aperto = (s: string) => s === "qte_to_contact" || s === "qte_contatto" || s === "qte_quote";

export function perAnno(righe: RigaAnno[], annoCorrente: number): Anno[] {
  const anni: Anno[] = [0, 1, 2].map((k) => ({
    anno: annoCorrente + k, confermati: 0, preventivi: 0, importi: 0,
    mesi: Array.from({ length: 12 }, () => ({ confermati: 0, preventivi: 0 })),
  }));
  for (const r of righe) {
    if (!r.data_inizio) continue;
    const a = anni.find((x) => x.anno === Number(r.data_inizio!.slice(0, 4)));
    if (!a) continue;
    const m = a.mesi[Number(r.data_inizio.slice(5, 7)) - 1];
    if (confermato(r.stato)) { a.confermati++; m.confermati++; a.importi += r.importo; }
    else if (aperto(r.stato)) { a.preventivi++; m.preventivi++; }
  }
  // l'anno in corso sempre; i successivi solo se c'è almeno un Matrimonio
  return anni.filter((a, i) => i === 0 || a.confermati + a.preventivi > 0);
}
