/**
 * Timeline del Matrimonio: righe con ora, momento, luogo e nota; la nota può essere privata (mai agli Sposi).
 * Si compila a tabella nell'admin; resta il formato testo per incollarla:
 *   "16.00 Rito civile | Villa Conti Cipolla | ingresso con i testimoni"   ora (facoltativa), momento | luogo | nota
 *   "17.00 Aperitivo | Villa | # parcheggio sul retro"                     nota privata (col #)
 *   "# parcheggio sul retro"                                              da sola: nota privata della riga sopra
 * Nel testo un orario più piccolo del precedente (dopo mezzanotte) passa al giorno dopo.
 */
export type RigaTimeline = {
  giorno: number; ordine: number; ora: string | null; fase: string; luogo: string | null;
  nota: string | null; nota_riservata: boolean; nota_privata: boolean;
};

const unisci = (a: string | null, b: string) => (a ? `${a} · ${b}` : b);

export function leggiTimeline(testo: string): { righe: RigaTimeline[]; errori: string[] } {
  const righe: RigaTimeline[] = [];
  const errori: string[] = [];
  let giorno = 1, ultimoMinuto = -1;
  testo.split(/\r?\n/).forEach((grezza, n) => {
    const r = grezza.trim();
    if (!r) return;
    if (r.startsWith("#")) {
      const privata = r.replace(/^#+\s*/, "");
      const sopra = righe.at(-1);
      if (!privata) return;
      if (sopra) { sopra.nota = unisci(sopra.nota, privata).slice(0, 500); sopra.nota_riservata = true; }
      else errori.push(`Riga ${n + 1}: la nota privata va sotto un momento (o nelle Note private del Matrimonio)`);
      return;
    }
    const m = r.match(/^(\d{1,2})[.:](\d{2})\s+(.+)$/);
    let ora: string | null = null, resto = r;
    if (m) {
      const h = Number(m[1]), min = Number(m[2]);
      if (h > 23 || min > 59) { errori.push(`Riga ${n + 1}: orario ${m[1]}.${m[2]} non valido`); return; }
      const minuti = h * 60 + min;
      if (ultimoMinuto >= 0 && minuti < ultimoMinuto) giorno++;
      ultimoMinuto = minuti;
      ora = `${String(h).padStart(2, "0")}:${m[2]}`;
      resto = m[3];
    }
    // Un "#" apre la parte privata: non deve mai finire nel testo per gli Sposi (vince sulla nota pubblica).
    const cancelletto = resto.indexOf("#");
    const privata = cancelletto >= 0 ? resto.slice(cancelletto).replace(/^#+\s*/, "").trim() : "";
    if (cancelletto >= 0) resto = resto.slice(0, cancelletto);
    const [fase, luogo, ...altro] = resto.split("|").map((x) => x.trim());
    if (!fase) { errori.push(`Riga ${n + 1}: manca il momento`); return; }
    const pubblica = altro.filter(Boolean).join(" | ");
    const nota = privata ? unisci(pubblica || null, privata) : pubblica;
    righe.push({
      giorno, ordine: righe.length + 1, ora, fase: fase.slice(0, 300), luogo: luogo?.slice(0, 300) || null,
      nota: nota.slice(0, 500) || null, nota_riservata: !!privata, nota_privata: false,
    });
  });
  return { righe, errori };
}

export function scriviTimeline(righe: { ora: string | null; fase: string; luogo: string | null; nota?: string | null; nota_riservata?: boolean; nota_privata: boolean }[]): string {
  return righe.map((r) => {
    if (r.nota_privata) return `# ${r.fase}`;
    const ora = r.ora ? r.ora.slice(0, 5).replace(":", ".") + " " : "";
    const nota = r.nota ? (r.nota_riservata ? `# ${r.nota}` : r.nota) : "";
    const coda = nota ? ` | ${r.luogo ?? ""} | ${nota}` : r.luogo ? ` | ${r.luogo}` : "";
    return `${ora}${r.fase}${coda}`;
  }).join("\n");
}

// ---------- Tabella ----------

/** Riga dell'editor a tabella. ora "hh:mm" o vuota; privata = la nota è solo per l'admin. */
export type RigaEditor = { ora: string; fase: string; luogo: string; nota: string; privata: boolean };

/** Prima delle 6 è notte: la riga va dopo quelle della sera (giorno dopo). */
const ALBA = 6 * 60;
const minuti = (ora: string) => { const [h, m] = ora.split(":").map(Number); return h * 60 + m; };
const chiave = (ora: string) => minuti(ora) + (minuti(ora) < ALBA ? 1440 : 0);

/** Orari a quarti d'ora, dalle 6.00 alle 5.45 del giorno dopo. */
export const SLOT_ORARI: string[] = Array.from({ length: 96 }, (_, i) => {
  const t = (ALBA + i * 15) % 1440;
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
});

/** Le righe con l'orario si mettono in ordine tra loro; quelle senza orario restano dove sono. */
export function ordinaRighe<T extends { ora: string }>(righe: T[]): T[] {
  const conOra = righe.filter((r) => r.ora).sort((a, b) => chiave(a.ora) - chiave(b.ora));
  let i = 0;
  return righe.map((r) => (r.ora ? conOra[i++] : r));
}

/** Righe dell'editor → righe del database (ordine, giorno). Le righe vuote si scartano. */
export function daEditor(righe: RigaEditor[]): RigaTimeline[] {
  const out: RigaTimeline[] = [];
  let giorno = 1;
  for (const r of ordinaRighe(righe)) {
    const fase = r.fase.trim(), luogo = r.luogo.trim(), nota = r.nota.trim();
    if (r.ora) giorno = chiave(r.ora) >= 1440 ? 2 : 1;
    if (!fase && !luogo && !nota) continue;
    out.push({
      giorno, ordine: out.length + 1, ora: r.ora || null, fase: (fase || "—").slice(0, 300), luogo: luogo.slice(0, 300) || null,
      nota: nota.slice(0, 500) || null, nota_riservata: !!nota && r.privata, nota_privata: false,
    });
  }
  return out;
}

/** Righe del database (o lette dal testo) → righe dell'editor. Una vecchia riga-nota privata diventa una riga con la sola nota privata. */
export function aEditor(righe: { ora: string | null; fase: string | null; luogo: string | null; nota?: string | null; nota_riservata?: boolean; nota_privata: boolean }[]): RigaEditor[] {
  return righe.map((r) => r.nota_privata
    ? { ora: r.ora?.slice(0, 5) ?? "", fase: "", luogo: "", nota: r.fase ?? "", privata: true }
    : { ora: r.ora?.slice(0, 5) ?? "", fase: r.fase ?? "", luogo: r.luogo ?? "", nota: r.nota ?? "", privata: !!r.nota_riservata });
}

// ---------- Scalette tipo ----------

export type Scaletta = { nome: string; formule: string[]; righe: { fase: string; luogo: string }[] };

/** La scaletta che corrisponde alla formula (es. "W-REL-1F" → quella con "REL"), altrimenti la prima. */
export function scalettaPerFormula(scalette: Scaletta[], formula: string | null): number {
  if (!formula) return 0;
  const parti = formula.toUpperCase().split(/[^A-Z0-9]+/);
  const i = scalette.findIndex((s) => s.formule.some((f) => parti.includes(f.toUpperCase())));
  return Math.max(0, i);
}

const RITO: Record<string, string> = { REL: "cristiano", CIV: "civile", SIM: "simbolico" };

/** Compila la scaletta con i nomi degli Sposi, le case dei preparativi e la location. */
export function compilaScaletta(s: Scaletta, x: { sposo1: string; sposo2: string; casa1: string; casa2: string; location: string; formula: string | null }): RigaEditor[] {
  const parti = (x.formula ?? "").toUpperCase().split(/[^A-Z0-9]+/);
  const rito = Object.entries(RITO).find(([k]) => parti.includes(k))?.[1] ?? "";
  const valori: Record<string, string> = { ...x, formula: x.formula ?? "", rito };
  // Senza un nome: "Preparativi di " → "Preparativi", "di e Giorgia" → "di Giorgia".
  const sostituisci = (t: string) => {
    let s = t.replace(/\{(\w+)\}/g, (_, k: string) => valori[k] ?? "").replace(/\s+/g, " ").replace(/ di e /gi, " di ").trim();
    for (let prima = ""; prima !== s;) { prima = s; s = s.replace(/\s(di|e)$/i, "").trim(); }
    return s;
  };
  return s.righe.map((r) => ({ ora: "", fase: sostituisci(r.fase), luogo: sostituisci(r.luogo), nota: "", privata: false }));
}
