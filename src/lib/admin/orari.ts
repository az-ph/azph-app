/**
 * Ora di inizio, ora di fine e data di fine ricavate dalla timeline, come nel foglio:
 * inizio = primo orario, fine = ultimo orario (se ce n'è più di uno), data di fine = giorno dell'ultimo orario.
 */
export interface Orari { ora_inizio: string | null; ora_fine: string | null; data_fine: string | null }

export function orariDaTimeline(
  righe: { giorno: number; ora: string | null; nota_privata?: boolean }[],
  dataInizio: string | null,
): Orari | null {
  const conOra = righe.filter((r) => r.ora && !r.nota_privata);
  if (!conOra.length || !dataInizio) return null;
  const primo = conOra[0], ultimo = conOra[conOra.length - 1];
  const d = new Date(`${dataInizio}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + (ultimo.giorno - 1));
  return {
    ora_inizio: hhmm(primo.ora!),
    ora_fine: conOra.length > 1 ? hhmm(ultimo.ora!) : null,
    data_fine: d.toISOString().slice(0, 10),
  };
}

const hhmm = (o: string) => o.slice(0, 5);

/** Differenze tra i dati del Matrimonio e quelli ricavati dalla timeline (null se coincidono o non ricavabili). */
export function differenzeOrari(
  attuali: { ora_inizio: string | null; ora_fine: string | null; data_fine: string | null },
  ricavati: Orari | null,
): Partial<Orari> | null {
  if (!ricavati) return null;
  const diff: Partial<Orari> = {};
  for (const k of ["ora_inizio", "ora_fine", "data_fine"] as const) {
    const a = attuali[k] ? String(attuali[k]).slice(0, k === "data_fine" ? 10 : 5) : null;
    if (a !== ricavati[k]) diff[k] = ricavati[k];
  }
  return Object.keys(diff).length ? diff : null;
}
