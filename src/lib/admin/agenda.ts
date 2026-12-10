/** Calcoli della sezione Calendario: griglia del mese e eventi giorno per giorno. Niente accessi esterni. */

export type EventoGiorno = { inizio: string; fine: string; tuttoIlGiorno: boolean };

const giorno = (iso: string) => iso.slice(0, 10);
const piu = (iso: string, n: number) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/** "aaaa-mm" valido, altrimenti il mese di oggi. */
export function meseDa(param: string | undefined, oggi: string): string {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(param ?? "") ? param! : oggi.slice(0, 7);
}

export function meseVicino(mese: string, n: number): string {
  const [a, m] = mese.split("-").map(Number);
  const t = a * 12 + (m - 1) + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`;
}

/** Settimane da lunedì a domenica che coprono il mese (giorni "aaaa-mm-gg"). */
export function grigliaMese(mese: string): string[][] {
  const primo = `${mese}-01`;
  const dow = (new Date(`${primo}T12:00:00Z`).getUTCDay() + 6) % 7; // 0 = lunedì
  let g = piu(primo, -dow);
  const settimane: string[][] = [];
  do {
    settimane.push(Array.from({ length: 7 }, (_, i) => piu(g, i)));
    g = piu(g, 7);
  } while (g.slice(0, 7) === mese);
  return settimane;
}

/** Giorni occupati da un evento. Un evento con orario che finisce entro le 6 del giorno dopo resta sul suo giorno. */
export function giorniEvento(e: EventoGiorno): string[] {
  const da = giorno(e.inizio);
  let a = giorno(e.fine);
  if (!e.tuttoIlGiorno && a > da && e.fine.slice(11, 16) <= "06:00") a = piu(a, -1);
  if (a < da) a = da;
  const out: string[] = [];
  for (let g = da; g <= a && out.length < 62; g = piu(g, 1)) out.push(g);
  return out;
}

export function perGiorno<T extends EventoGiorno>(eventi: T[]): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const e of eventi) for (const g of giorniEvento(e)) m.set(g, [...(m.get(g) ?? []), e]);
  // Prima le giornate intere, poi per orario
  for (const [g, l] of m) m.set(g, l.sort((x, y) => Number(y.tuttoIlGiorno) - Number(x.tuttoIlGiorno) || x.inizio.localeCompare(y.inizio)));
  return m;
}

/** Etichetta del tipo di lavoro dal titolo: [WDG], [QTE], [KOM], [FCO]… */
export function tipoLavoro(titolo: string): string | null {
  return /^\[([A-Z]{3})\]/.exec(titolo)?.[1] ?? null;
}
