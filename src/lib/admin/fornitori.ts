/**
 * Fornitori: confronto tra lo storico del foglio (fogli "Fornitori" e "Dati") e l'app.
 * Non cancella e non sovrascrive niente: aggiunge i fornitori che mancano, il profilo Instagram
 * dove l'app non l'ha, e i fornitori dei Matrimoni che nell'app non ne hanno ancora nessuno.
 */

export const chiaveNome = (n: string) => n.trim().replace(/\s+/g, " ").toLowerCase();

export interface FornitoreApp { id: string; nome: string; categoria: string | null; instagram: string | null }
export interface PianoFornitori {
  nuovi: { nome: string; categoria: string | null; instagram: string | null; sito?: string | null }[];
  instagram: { id: string; nome: string; instagram: string }[];
  /** Siti noti per fornitori dell'app che non ne hanno uno. */
  siti: { id: string; nome: string; sito: string }[];
  /** Collegamenti per i Matrimoni che nell'app non hanno fornitori. */
  collegamenti: { matrimonio_id: string; codice_id: string; nome: string; ruolo: string }[];
}

export function pianoFornitori(foglio: {
  storico: { categoria: string; nome: string; social?: string | null; instagram?: string | null }[];
  anagrafica: { nome: string; instagram: string | null }[];
  matrimoni: { codice_id: string; fornitori: { categoria: string; nome: string }[] }[];
  /** Siti già verificati, per nome (dati dell'istanza). */
  siti?: Record<string, string>;
}, app: {
  fornitori: (FornitoreApp & { sito?: string | null })[];
  matrimoni: { id: string; codice_id: string }[];
  conFornitori: Set<string>;
}): PianoFornitori {
  const inApp = new Map<string, FornitoreApp & { sito?: string | null }>();
  for (const f of app.fornitori) if (!inApp.has(chiaveNome(f.nome))) inApp.set(chiaveNome(f.nome), f);

  // Dal foglio: un fornitore per nome, con la prima categoria e il primo profilo trovati
  const daFoglio = new Map<string, { nome: string; categoria: string | null; instagram: string | null }>();
  for (const s of foglio.storico) {
    const k = chiaveNome(s.nome);
    const x = daFoglio.get(k);
    if (!x) daFoglio.set(k, { nome: s.nome.trim(), categoria: s.categoria || null, instagram: s.instagram ?? null });
    else if (!x.instagram && s.instagram) x.instagram = s.instagram;
  }
  const anagraficaVista = new Set<string>();
  for (const a of foglio.anagrafica) {
    const k = chiaveNome(a.nome);
    const x = daFoglio.get(k);
    if (!x) daFoglio.set(k, { nome: a.nome.trim(), categoria: null, instagram: a.instagram });
    // l'elenco del foglio "Dati" è l'anagrafica: il suo profilo vale più di quello delle singole righe
    else if (a.instagram && !anagraficaVista.has(k)) x.instagram = a.instagram;
    if (a.instagram) anagraficaVista.add(k);
  }

  const siti = new Map(Object.entries(foglio.siti ?? {}).map(([n, u]) => [chiaveNome(n), u]));
  const piano: PianoFornitori = { nuovi: [], instagram: [], siti: [], collegamenti: [] };
  for (const [k, f] of daFoglio) {
    const a = inApp.get(k);
    if (!a) piano.nuovi.push({ ...f, sito: siti.get(k) ?? null });
    else if (!a.instagram && f.instagram) piano.instagram.push({ id: a.id, nome: a.nome, instagram: f.instagram });
  }
  for (const [k, a] of inApp) {
    const u = siti.get(k);
    if (u && !a.sito) piano.siti.push({ id: a.id, nome: a.nome, sito: u });
  }

  const perCodice = new Map(app.matrimoni.map((m) => [m.codice_id, m.id]));
  for (const m of foglio.matrimoni) {
    const id = perCodice.get(m.codice_id);
    if (!id || app.conFornitori.has(id)) continue;
    const visti = new Set<string>();
    for (const f of m.fornitori) {
      const k = chiaveNome(f.nome);
      if (visti.has(k)) continue;
      visti.add(k);
      piano.collegamenti.push({ matrimonio_id: id, codice_id: m.codice_id, nome: f.nome.trim(), ruolo: f.categoria });
    }
  }
  return piano;
}

/**
 * Profili Instagram degli Sposi dal foglio (righe Bride e Groom): si abbinano allo Sposo/a dell'app
 * con lo stesso nome (o lo stesso nome di battesimo) e si scrivono solo dove l'app non ha il profilo.
 */
export function pianoProfiliSposi(
  foglio: { codice_id: string; profili_sposi?: { ruolo: string; nome: string; instagram: string }[] }[],
  app: { matrimoni: { id: string; codice_id: string }[]; sposi: { matrimonio_id: string; ordine: number; nome: string | null; instagram: string | null }[] },
): { profili: { matrimonio_id: string; codice_id: string; ordine: number; instagram: string }[]; senzaAbbinamento: string[] } {
  const perCodice = new Map(app.matrimoni.map((m) => [m.codice_id, m.id]));
  const out = { profili: [] as { matrimonio_id: string; codice_id: string; ordine: number; instagram: string }[], senzaAbbinamento: [] as string[] };
  const primo = (n: string) => chiaveNome(n).split(" ")[0];
  for (const m of foglio) {
    const id = perCodice.get(m.codice_id);
    if (!id) continue;
    const sposi = app.sposi.filter((s) => s.matrimonio_id === id && s.nome);
    for (const p of m.profili_sposi ?? []) {
      const s = sposi.find((x) => chiaveNome(x.nome!) === chiaveNome(p.nome))
        ?? (sposi.filter((x) => primo(x.nome!) === primo(p.nome)).length === 1 ? sposi.find((x) => primo(x.nome!) === primo(p.nome)) : undefined);
      if (!s) { out.senzaAbbinamento.push(`${m.codice_id} ${p.ruolo}`); continue; }
      if (!s.instagram) out.profili.push({ matrimonio_id: id, codice_id: m.codice_id, ordine: s.ordine, instagram: p.instagram });
    }
  }
  return out;
}

/**
 * Ordine dei fornitori come nel foglio, per i Matrimoni importati che nell'app non sono mai stati
 * riordinati (tutti i collegamenti con ordine 0).
 */
export function pianoOrdine(
  foglio: { codice_id: string; fornitori: { categoria: string; nome: string }[] }[],
  app: { matrimoni: { id: string; codice_id: string }[]; collegamenti: { matrimonio_id: string; fornitore_id: string; ordine: number; nome: string }[] },
): { matrimonio_id: string; fornitore_id: string; ordine: number }[] {
  const perCodice = new Map(app.matrimoni.map((m) => [m.codice_id, m.id]));
  const out: { matrimonio_id: string; fornitore_id: string; ordine: number }[] = [];
  for (const m of foglio) {
    const id = perCodice.get(m.codice_id);
    if (!id) continue;
    const qui = app.collegamenti.filter((c) => c.matrimonio_id === id);
    if (qui.length < 2 || qui.some((c) => c.ordine !== 0)) continue;
    const pos = new Map<string, number>();
    m.fornitori.forEach((f, i) => { if (!pos.has(chiaveNome(f.nome))) pos.set(chiaveNome(f.nome), i + 1); });
    for (const c of qui) out.push({ matrimonio_id: id, fornitore_id: c.fornitore_id, ordine: pos.get(chiaveNome(c.nome)) ?? 99 });
  }
  return out;
}
