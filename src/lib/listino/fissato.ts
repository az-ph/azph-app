/**
 * Prezzi fissati per Matrimonio: copia di prezzo e prezzo barrato delle voci attive del listino,
 * presa alla scelta della formula. Applicata alle righe del listino prima di ogni calcolo per quel Matrimonio.
 */
export type ListinoFissato = Record<string, { p: number; b: number | null }>;

type RigaPrezzo = { codice: string; prezzo: number; prezzo_barrato: number | null; attiva: boolean };

export function fissaListino(righe: RigaPrezzo[]): ListinoFissato {
  return Object.fromEntries(righe.filter((r) => r.attiva).map((r) => [r.codice, { p: r.prezzo, b: r.prezzo_barrato ?? null }]));
}

/** Righe del listino con i prezzi fissati del Matrimonio: solo le voci copiate, ai loro prezzi. Senza copia: il listino. */
export function applicaFissato<T extends RigaPrezzo>(righe: T[], fissato: unknown): T[] {
  if (!fissato || typeof fissato !== "object") return righe;
  const f = fissato as ListinoFissato;
  return righe.filter((r) => f[r.codice]).map((r) => ({ ...r, prezzo: f[r.codice].p, prezzo_barrato: f[r.codice].b, attiva: true }));
}
