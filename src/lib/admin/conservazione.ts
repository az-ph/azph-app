/** Conservazione dei dati: quali richieste non confermate vanno anonimizzate. Funzione pura. */

export const STATI_NON_CONFERMATI = ["clo_lost", "clo_no_answer"];
export const MESI_CONSERVAZIONE_RICHIESTE = 24;

export type Candidato = { id: string; stato: string; data_inizio: string | null; created_at: string; anonimizzato_il: string | null; confermato: boolean };

/** Data limite: tutto ciò che è prima va anonimizzato (aaaa-mm-gg). */
export function limiteConservazione(oggi: string, mesi = MESI_CONSERVAZIONE_RICHIESTE): string {
  const d = new Date(Date.parse(oggi + "T12:00:00Z"));
  d.setUTCMonth(d.getUTCMonth() - mesi);
  return d.toISOString().slice(0, 10);
}

/** Non confermati, non ancora anonimizzati, con data del Matrimonio (o, senza data, della richiesta) oltre il limite. */
export function daAnonimizzare(righe: Candidato[], oggi: string, mesi = MESI_CONSERVAZIONE_RICHIESTE): string[] {
  const limite = limiteConservazione(oggi, mesi);
  return righe.filter((m) => STATI_NON_CONFERMATI.includes(m.stato) && !m.anonimizzato_il && !m.confermato
    && (m.data_inizio ?? m.created_at.slice(0, 10)) < limite).map((m) => m.id);
}
