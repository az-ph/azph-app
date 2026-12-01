/** Link a Google Maps per i luoghi della timeline (nessuna chiamata a Google: solo indirizzi di ricerca). */

/** Testo da cercare: "Casa privata - Paese" e "Casa - Via…" senza la parte generica. */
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

/** Il luogo è "nuovo" se c'è, non è da definire e cambia rispetto alla riga precedente con un luogo. */
export function luogoNuovo(luogo: string | null | undefined, precedente: string | null | undefined): boolean {
  const l = luogo?.trim();
  return !!l && !/^tbd\b/i.test(l) && l !== precedente?.trim();
}
