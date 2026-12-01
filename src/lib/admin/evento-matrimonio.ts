/** Evento [WDG]/[QTE] di un Matrimonio nel calendario del titolare. Funzioni pure. */
import type { EventoCalendario } from "@/lib/google/calendario";

export type DatiEvento = {
  codice: string; stato: string; fonte: string | null; nomi: string;
  dataInizio: string | null; dataFine: string | null; oraInizio: string | null; oraFine: string | null;
  luogo: string; telefoni: { nome: string; telefono: string }[]; scheda: string;
  timeline: { giorno: number; ora: string | null; fase?: string | null; luogo?: string | null; ordine?: number | null; nota_privata?: boolean | null }[];
  esempio?: boolean;
};

/** Etichetta del calendario per lo stato, o null se l'evento non deve esserci (come il vecchio foglio). */
export function etichetta(stato: string): "QTE" | "WDG" | null {
  if (stato === "qte_quote") return "QTE";
  if (stato.startsWith("wdg_") || stato === "clo_completed") return "WDG";
  return null;
}

const hhmm = (t: string | null | undefined) => (t ? t.slice(0, 5) : null);
const minuti = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
function piuGiorni(iso: string, n: number): string {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function eventoMatrimonio(m: DatiEvento): EventoCalendario | null {
  const tag = etichetta(m.stato);
  if (!tag || !m.dataInizio || m.esempio) return null;
  const titolo = `[${tag}]${m.fonte ? `[${m.fonte}]` : ""} ${m.nomi}`;
  const tappe = luoghiDellaGiornata(m.timeline);
  const descrizione = [
    ...m.telefoni.filter((t) => t.telefono).map((t) => `${t.nome}: ${t.telefono}`),
    `Scheda ${m.codice}: ${m.scheda}`,
    ...(tappe.length ? ["", "Luoghi:", ...tappe.map((t) => `${t.ora ? `${t.ora.replace(":", ".")} ` : ""}${t.luogo}: ${linkMappa(t.luogo)}`)] : []),
    ...(tappe.length > 1 ? ["", `Percorso della giornata: ${linkPercorso(tappe.map((t) => t.luogo))}`] : []),
  ].join("\n");
  const luogo = m.luogo || undefined;

  // Orari: quelli del Matrimonio, altrimenti dalla timeline (prima e ultima riga con l'ora)
  const conOra = m.timeline.filter((r) => r.ora).sort((a, b) => a.giorno - b.giorno || a.ora!.localeCompare(b.ora!));
  // 00.00 come ora di inizio arriva dal foglio quando la cella era vuota: si usa la timeline
  const inizio = (m.oraInizio && hhmm(m.oraInizio) !== "00:00" ? hhmm(m.oraInizio) : null) ?? hhmm(conOra[0]?.ora);
  const ultima = conOra.at(-1);
  const fine = hhmm(m.oraFine) ?? hhmm(ultima?.ora);
  const al = m.dataFine && m.dataFine > m.dataInizio ? m.dataFine : m.dataInizio; // data fine mancante o sbagliata
  if (!inizio || !fine) return { titolo, descrizione, luogo, giorni: { dal: m.dataInizio, al } };

  let giornoFine = m.dataFine && m.dataFine >= m.dataInizio ? m.dataFine : piuGiorni(m.dataInizio, m.oraFine ? 0 : Math.max(0, (ultima?.giorno ?? 1) - 1));
  if (giornoFine === m.dataInizio && minuti(fine) <= minuti(inizio)) giornoFine = piuGiorni(m.dataInizio, 1); // dopo mezzanotte
  const durata = Math.round((Date.parse(`${giornoFine}T${fine}:00Z`) - Date.parse(`${m.dataInizio}T${inizio}:00Z`)) / 60000);
  return { titolo, descrizione, luogo, inizio: `${m.dataInizio}T${inizio}`, minuti: Math.max(30, durata) };
}

/** Luoghi della timeline in ordine, senza ripetizioni consecutive, note private e luoghi da definire. */
export function luoghiDellaGiornata(righe: DatiEvento["timeline"]): { ora: string | null; luogo: string }[] {
  const ordinate = [...righe].filter((r) => !r.nota_privata)
    .sort((a, b) => a.giorno - b.giorno || (a.ordine ?? 0) - (b.ordine ?? 0) || (a.ora ?? "").localeCompare(b.ora ?? ""));
  const out: { ora: string | null; luogo: string }[] = [];
  for (const r of ordinate) {
    const l = r.luogo?.trim();
    if (!l || /^tbd\b/i.test(l) || out.at(-1)?.luogo === l) continue;
    out.push({ ora: hhmm(r.ora), luogo: l });
  }
  return out;
}

/** Testo da cercare su Maps: "Casa privata - Paese" e "Casa - Via…" senza la parte generica. */
export function cercaMaps(luogo: string): string {
  return luogo.replace(/^casa( privata)?\s*-\s*/i, "").trim();
}
export const linkMappa = (luogo: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(cercaMaps(luogo))}`;
/** Percorso in auto con tutte le tappe (Google Maps ne accetta al massimo 10). */
export function linkPercorso(luoghi: string[]): string {
  const q = luoghi.map(cercaMaps).slice(0, 10);
  const u = new URLSearchParams({ api: "1", origin: q[0], destination: q.at(-1)!, travelmode: "driving" });
  if (q.length > 2) u.set("waypoints", q.slice(1, -1).join("|"));
  return `https://www.google.com/maps/dir/?${u.toString()}`;
}

/** Evento del vecchio foglio da riprendere: stesso giorno, [WDG]/[QTE] e gli stessi nomi. */
export function eventoDaRiprendere(eventi: { id: string; titolo: string }[], nomi: string): string | null {
  const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim();
  const n = norm(nomi);
  if (!n) return null;
  const trovati = eventi.filter((e) => /^\[(WDG|QTE)\]/i.test(e.titolo) && norm(e.titolo.replace(/^(\[[^\]]*\])+\s*/, "")) === n);
  return trovati.length === 1 ? trovati[0].id : null;
}
