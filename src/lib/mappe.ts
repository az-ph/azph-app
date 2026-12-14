/** Link a Google Maps per i luoghi della timeline (nessuna chiamata a Google: solo indirizzi di ricerca). */

/** Testo da cercare: "Casa privata - Paese" e "Casa - Via…" senza la parte generica. */
export function cercaMaps(luogo: string): string {
  return luogo.replace(CASA, "").trim();
}
const CASA = /^cas[ae]( privat[ae])?(\s*-\s*|\s*$)/i;

/** "Casa privata - Paese" senza via né CAP: non c'è un punto preciso da aprire in Maps. */
export function casaSenzaIndirizzo(luogo: string): boolean {
  return CASA.test(luogo.trim()) && !/\d/.test(luogo);
}
export const linkMappa = (luogo: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(cercaMaps(luogo))}`;

/** Percorso in auto con tutte le tappe (Google Maps ne accetta al massimo 10). */
export function linkPercorso(luoghi: string[]): string {
  const q = luoghi.map(cercaMaps).slice(0, 10);
  const u = new URLSearchParams({ api: "1", origin: q[0], destination: q.at(-1)!, travelmode: "driving" });
  if (q.length > 2) u.set("waypoints", q.slice(1, -1).join("|"));
  return `https://www.google.com/maps/dir/?${u.toString()}`;
}

/** Il luogo è "nuovo" se c'è, non è da definire e cambia rispetto alla riga precedente con un luogo. */
export function luogoNuovo(luogo: string | null | undefined, precedente: string | null | undefined): boolean {
  const l = luogo?.trim();
  return !!l && !daDefinire(l) && l !== precedente?.trim();
}

/** Luogo dell'anagrafica (location, chiese…) con indirizzo e link preciso. */
export type LuogoNoto = { nome: string; comune: string | null; provincia?: string | null; indirizzo?: string | null; maps_url?: string | null };

const norm = (t: string) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/['’]/g, "'").replace(/\s+/g, " ").trim();

/** Il luogo della timeline ("Nome - Comune PROV") corrisponde a un luogo dell'anagrafica: stesso nome e, se serve, stesso comune. */
export function luogoNoto(luogo: string, noti: LuogoNoto[]): LuogoNoto | null {
  const [nome, ...resto] = luogo.split(" - ");
  const dove = norm(resto.join(" - "));
  const stessi = noti.filter((n) => norm(n.nome) === norm(nome));
  // Una sola scheda con quel nome: va bene anche per una frazione ("Grazie MN" → Curtatone MN),
  // non per un'altra provincia (la chiesa omonima di Sermide MN per una timeline a Torri del Benaco VR).
  const prov = /\b([A-Z]{2})\s*$/.exec(resto.join(" - ").trim())?.[1];
  const stessaProvincia = (n: LuogoNoto) => !prov || !n.provincia || n.provincia.toUpperCase() === prov;
  if (stessi.length <= 1) return stessi[0] && stessaProvincia(stessi[0]) ? stessi[0] : null;
  return stessi.find((n) => n.comune && dove.includes(norm(n.comune))) ?? null;
}

/** "TBD", "da definire", "Location da definire - Garda VR": il posto non è ancora deciso. */
export function daDefinire(luogo: string): boolean {
  return /^tbd\b/i.test(luogo.trim()) || /\bda definire\b/i.test(luogo);
}

/** Link per un luogo: quello preciso dell'anagrafica, poi la ricerca con l'indirizzo, poi la ricerca per testo; nessuno per una casa privata senza indirizzo o un luogo da definire. */
export function linkLuogo(luogo: string, noti: LuogoNoto[]): string | null {
  if (casaSenzaIndirizzo(luogo) || daDefinire(luogo)) return null;
  const n = luogoNoto(luogo, noti);
  if (n?.maps_url) return n.maps_url;
  if (n?.indirizzo) return linkMappa(conComune(n));
  return linkMappa(luogo);
}

/** Per il percorso: indirizzo dell'anagrafica se c'è, altrimenti il testo del luogo. */
export function tappaPercorso(luogo: string, noti: LuogoNoto[]): string {
  const n = luogoNoto(luogo, noti);
  return n?.indirizzo ? conComune(n) : luogo;
}

/** "Nome, via civico, CAP Comune": il CAP da solo non basta (37010 è di mezzo lago di Garda). */
function conComune(n: LuogoNoto): string {
  const c = n.comune && !norm(n.indirizzo ?? "").includes(norm(n.comune)) ? ` ${n.comune}` : "";
  return `${n.nome}, ${n.indirizzo}${c}`;
}
