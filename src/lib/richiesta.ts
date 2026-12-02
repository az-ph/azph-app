import { z } from "zod";

/** Richiesta di preventivo dal form del sito: campi del form (tutti testo). */
const t = (max: number) => z.string().trim().max(max).optional().default("");
export const CampiRichiesta = z.object({
  nome1: t(80), cognome1: t(80), telefono1: t(40), email1: t(160),
  nome2: t(80), cognome2: t(80), telefono2: t(40), email2: t(160),
  data: z.string().trim().regex(/^(\d{4}-\d{2}-\d{2})?$/).optional().default(""),
  data_da_definire: t(10),
  rito: t(40), cerimonia: t(200), ora_rito: z.string().trim().regex(/^(\d{2}:\d{2})?$/).optional().default(""),
  ricevimento: t(200), preparativi: t(200), interessi: t(300), note: t(3000), conosciuto: t(60),
  privacy: t(10), sito: t(200), da: t(20), k: t(80),
});
export type Richiesta = z.infer<typeof CampiRichiesta>;

const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Controlli del form pubblico: nomi e cognomi di entrambi, telefono, email, consenso privacy. */
export function erroriRichiesta(r: Richiesta): string | null {
  if (!r.nome1 || !r.cognome1 || !r.nome2 || !r.cognome2) return "Mancano nome e cognome di entrambi.";
  if (!r.telefono1) return "Manca il telefono.";
  if (!r.email1 || !email.test(r.email1)) return "Manca l'email o non sembra corretta.";
  if (r.email2 && !email.test(r.email2)) return "L'email non sembra corretta.";
  if (!r.privacy) return "Serve il consenso privacy per potervi ricontattare.";
  return null;
}

const gg = (iso: string) => iso.split("-").reverse().join("/");
const pulisci = (x: string) => x.replace(/\s+/g, " ").trim();

/** Fonte dalla risposta "Come mi avete conosciuto?": codice della fonte con lo stesso nome, altrimenti quella del sito (Internet/Web/Sito). */
export function fonteDa(conosciuto: string, fonti: { codice: string; nome: string }[]): string | null {
  const n = conosciuto.toLowerCase().trim();
  const uguale = n ? fonti.find((f) => f.nome.toLowerCase() === n || f.codice.toLowerCase() === n) : undefined;
  if (uguale) return uguale.codice;
  return fonti.find((f) => /^(internet|web|sito)/i.test(f.nome))?.codice ?? null;
}

/** Il testo del ricevimento nomina una sola location dell'anagrafica: è quella. */
export function locationDa(testo: string, location: { id: string; nome: string }[]): string | null {
  const norm = (x: string) => x.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/['’]/g, "'").replace(/\s+/g, " ").trim();
  const n = norm(testo);
  if (n.length < 3) return null;
  const trovate = location.filter((l) => norm(l.nome).length >= 4 && n.includes(norm(l.nome)));
  return trovate.length === 1 ? trovate[0].id : null;
}

/** Note private del nuovo Matrimonio: tutto quello che la coppia ha scritto, in una riga leggibile. */
export function notaRichiesta(r: Richiesta, oggi: string): string {
  const parti = [`Richiesta dal form del sito (${gg(oggi)}).`];
  parti.push(r.data ? `Data ${gg(r.data)}.` : "Data da definire.");
  if (r.rito || r.cerimonia || r.ora_rito)
    parti.push(`Rito${r.rito ? ` ${r.rito.toLowerCase()}` : ""}${r.cerimonia ? ` – ${r.cerimonia}` : ""}${r.ora_rito ? `, ore ${r.ora_rito.replace(":", ".")}` : ""}.`);
  if (r.ricevimento) parti.push(`Ricevimento: ${r.ricevimento}.`);
  if (r.preparativi) parti.push(`Preparativi: ${r.preparativi}.`);
  if (r.interessi) parti.push(`Interessi: ${r.interessi.toLowerCase()}.`);
  if (r.conosciuto) parti.push(`Conosciuto tramite: ${r.conosciuto}.`);
  if (r.note) parti.push(`Note: "${pulisci(r.note)}"`);
  return parti.map(pulisci).join(" ").slice(0, 4000);
}

export const nomeCompleto = (nome: string, cognome: string) => pulisci(`${nome} ${cognome}`);
