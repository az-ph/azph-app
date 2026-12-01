import Link from "next/link";
import { supabaseSessione } from "@/lib/supabase/sessione";
import { aPagine } from "@/lib/supabase/pagine";
import { euro } from "@/lib/formato";
import { Testata } from "../ui";
import { Modulo } from "../matrimoni/modulo";
import { Campo, Spunta, inp } from "../matrimoni/campi";
import { Filtro } from "./filtro";
import { luogoNoto } from "@/lib/mappe";
import { salvaFornitore, salvaLocation, salvaVoce } from "./azioni";

const SCHEDE = [
  { k: "listino", t: "Listino" },
  { k: "location", t: "Location" },
  { k: "fornitori", t: "Fornitori" },
] as const;
const CATEGORIE = ["formula", "omaggio", "extra", "prewedding", "album", "replica", "video-base", "video", "duo"];
const eur = (c: number | null) => (c == null ? "" : (c / 100).toLocaleString("it-IT", { minimumFractionDigits: c % 100 ? 2 : 0 }));
const cerca = (...x: (string | null | undefined)[]) => x.filter(Boolean).join(" ").toLowerCase();

type Params = { searchParams: Promise<{ t?: string }> };

export default async function Anagrafiche({ searchParams }: Params) {
  const t = (await searchParams).t ?? "listino";
  return (
    <div className="max-w-4xl">
      <Testata titolo="Anagrafiche" sotto="Listino, location e fornitori: si modificano qui, non più nel foglio." />
      <nav className="f-schede mb-6" aria-label="Schede">
        {SCHEDE.map((x) => <Link key={x.k} href={`?t=${x.k}`} aria-current={t === x.k ? "page" : undefined}>{x.t}</Link>)}
      </nav>
      {t === "listino" && <Listino />}
      {t === "location" && <Luoghi />}
      {t === "fornitori" && <Fornitori />}
    </div>
  );
}

function Riga({ titolo, dettaglio, cercaIn, children, spenta }: { titolo: React.ReactNode; dettaglio?: React.ReactNode; cercaIn: string; children: React.ReactNode; spenta?: boolean }) {
  return (
    <details data-cerca={cercaIn} className="f-carta group">
      <summary className={`flex flex-wrap items-baseline gap-x-3 gap-y-0.5 px-4 py-3 cursor-pointer list-none ${spenta ? "opacity-55" : ""}`}>
        <span className="font-medium">{titolo}</span>
        {dettaglio && <span className="text-sm text-tenue">{dettaglio}</span>}
        <span className="ml-auto text-xs text-tenue group-open:hidden">Modifica</span>
      </summary>
      <div className="px-4 pb-4 pt-1 border-t border-bordo">{children}</div>
    </details>
  );
}

// ---------- Listino ----------

type Voce = {
  id: string; codice: string; categoria: string; voce: string; descrizione: string | null; prezzo: number; prezzo_barrato: number | null;
  gruppo: string | null; collegata_a: string | null; solo_se: string | null; riepilogo: string | null; collaboratore: string | null;
  attiva: boolean; nota_privata: boolean; ordine: number;
};

async function Listino() {
  const supabase = await supabaseSessione();
  const { data } = await supabase.from("voce_listino")
    .select("id, codice, categoria, voce, descrizione, prezzo, prezzo_barrato, gruppo, collegata_a, solo_se, riepilogo, collaboratore, attiva, nota_privata, ordine")
    .order("ordine");
  const voci = (data ?? []) as Voce[];
  const prossimo = Math.max(0, ...voci.map((v) => v.ordine)) + 1;
  return (
    <div id="elenco-listino" className="flex flex-col gap-2">
      <p className="text-sm text-tenue mb-2">I Matrimoni già preventivati tengono i loro prezzi (fissati alla scelta della formula): un prezzo cambiato qui vale per i preventivi nuovi o per chi &quot;riallinea al listino&quot;. Testi e regole valgono per tutti. Una voce che non si propone più si spegne, non si cancella.</p>
      <div className="flex flex-wrap items-center gap-3 mb-2"><Filtro ambito="elenco-listino" segnaposto="Cerca voce o codice" /></div>
      {voci.map((v) => (
        <Riga key={v.id} spenta={!v.attiva} cercaIn={cerca(v.codice, v.voce, v.categoria)}
          titolo={<>{v.voce} <span className="text-xs text-tenue font-normal">{v.codice}</span></>}
          dettaglio={<>{v.categoria} · <span className="tabular-nums">{euro(v.prezzo)}</span>{v.prezzo_barrato ? <s className="ml-1.5 tabular-nums">{euro(v.prezzo_barrato)}</s> : null}{!v.attiva && " · spenta"}</>}>
          <FormVoce v={v} />
        </Riga>
      ))}
      <Riga titolo="+ Nuova voce" cercaIn="" ><FormVoce prossimo={prossimo} /></Riga>
    </div>
  );
}

function FormVoce({ v, prossimo }: { v?: Voce; prossimo?: number }) {
  return (
    <Modulo azione={salvaVoce} className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-3">
      <input type="hidden" name="id" value={v?.id ?? ""} />
      <Campo etichetta="Codice">
        <input name="codice" defaultValue={v?.codice ?? ""} readOnly={!!v} required className={`${inp} ${v ? "opacity-60" : ""}`} />
      </Campo>
      <Campo etichetta="Categoria">
        <select name="categoria" defaultValue={v?.categoria ?? "extra"} className={inp}>{CATEGORIE.map((c) => <option key={c}>{c}</option>)}</select>
      </Campo>
      <Campo etichetta="Prezzo (€)"><input name="prezzo" defaultValue={eur(v?.prezzo ?? null)} inputMode="decimal" className={inp} /></Campo>
      <Campo etichetta="Prezzo barrato (€)"><input name="prezzo_barrato" defaultValue={eur(v?.prezzo_barrato ?? null)} inputMode="decimal" className={inp} /></Campo>
      <div className="sm:col-span-2 lg:col-span-4"><Campo etichetta="Voce (come la vedono gli Sposi)"><input name="voce" defaultValue={v?.voce ?? ""} required className={inp} /></Campo></div>
      <div className="sm:col-span-2 lg:col-span-4"><Campo etichetta="Descrizione"><textarea name="descrizione" rows={3} defaultValue={v?.descrizione ?? ""} className={inp} /></Campo></div>
      <Campo etichetta="Gruppo (scelta unica)"><input name="gruppo" defaultValue={v?.gruppo ?? ""} className={inp} /></Campo>
      <Campo etichetta="Collegata a (codici)"><input name="collegata_a" defaultValue={v?.collegata_a ?? ""} placeholder="alb-std,alb-prm" className={inp} /></Campo>
      <Campo etichetta="Solo se"><input name="solo_se" defaultValue={v?.solo_se ?? ""} className={inp} /></Campo>
      <Campo etichetta="Riepilogo (importo)"><input name="riepilogo" defaultValue={v?.riepilogo ?? ""} placeholder="servizio, album…" className={inp} /></Campo>
      <Campo etichetta="Collaboratore"><input name="collaboratore" defaultValue={v?.collaboratore ?? ""} className={inp} /></Campo>
      <Campo etichetta="Ordine"><input name="ordine" type="number" min={0} defaultValue={v?.ordine ?? prossimo ?? 0} className={inp} /></Campo>
      <div className="flex flex-col gap-2 justify-end pb-1 sm:col-span-2">
        <Spunta nome="attiva" etichetta="Attiva (si propone)" attiva={v ? v.attiva : true} />
        <Spunta nome="nota_privata" etichetta="Nota privata (non la vedono gli Sposi)" attiva={v?.nota_privata} />
      </div>
    </Modulo>
  );
}

// ---------- Location ----------

type Luogo = { id: string; nome: string; comune: string | null; provincia: string | null; galleria_url: string | null; copertina_url: string | null; tipo: string; indirizzo: string | null; maps_url: string | null };
const TIPO_LUOGO: Record<string, string> = { location: "Location", chiesa: "Chiesa", altro: "Altro luogo" };

async function Luoghi() {
  const supabase = await supabaseSessione();
  const [l, m, tl] = await Promise.all([
    supabase.from("location").select("id, nome, comune, provincia, galleria_url, copertina_url, tipo, indirizzo, maps_url").order("nome"),
    aPagine<{ location_id: string | null }>((da, a) => supabase.from("matrimonio").select("location_id").not("location_id", "is", null).order("id").range(da, a)),
    aPagine<{ luogo: string | null }>((da, a) => supabase.from("timeline").select("luogo").eq("nota_privata", false).not("luogo", "is", null).order("id").range(da, a)),
  ]);
  const usi = new Map<string, number>();
  for (const x of m.data) if (x.location_id) usi.set(x.location_id, (usi.get(x.location_id) ?? 0) + 1);
  const luoghi = (l.data ?? []) as Luogo[];
  // Luoghi della timeline non ancora in anagrafica (chiese, ville…), i più usati prima
  const conti = new Map<string, number>();
  for (const r of tl.data) {
    const x = r.luogo?.trim();
    if (!x || /^casa\b|^tbd\b/i.test(x)) continue;
    conti.set(x, (conti.get(x) ?? 0) + 1);
  }
  const daAggiungere = [...conti].filter(([x]) => !luogoNoto(x, luoghi)).sort((a, b) => b[1] - a[1]).slice(0, 40);
  return (
    <div id="elenco-location" className="flex flex-col gap-2">
      <p className="text-sm text-tenue mb-2">Location del ricevimento, chiese e altri luoghi. Indirizzo e link di Google Maps servono ai link della timeline (pagina Sposi e calendario): un luogo della timeline scritto &quot;Nome - Comune&quot; usa la scheda con lo stesso nome. Nel Matrimonio si scelgono solo le Location.</p>
      <div className="flex flex-wrap items-center gap-3 mb-2"><Filtro ambito="elenco-location" segnaposto="Cerca luogo o comune" /><span className="text-sm text-tenue">{luoghi.length} luoghi</span></div>
      <Riga titolo="+ Nuovo luogo" cercaIn=""><FormLocation /></Riga>
      {daAggiungere.length > 0 && (
        <details className="f-carta">
          <summary className="px-4 py-3 cursor-pointer text-sm">Luoghi delle timeline senza scheda · {daAggiungere.length}</summary>
          <div className="px-4 pb-4 flex flex-col gap-2">
            {daAggiungere.map(([x, n]) => {
              const [nome, ...resto] = x.split(" - ");
              const dove = resto.join(" - ").trim();
              const prov = dove.match(/\b([A-Z]{2})$/)?.[1] ?? "";
              return (
                <Riga key={x} cercaIn={cerca(x)} titolo={x} dettaglio={`${n} righe di timeline`}>
                  <FormLocation iniziale={{ nome: nome.trim(), comune: prov ? dove.slice(0, -2).trim() : dove, provincia: prov, tipo: /chiesa|santuario|duomo|parrocchi|pieve|basilica|cattedrale|abbazia/i.test(nome) ? "chiesa" : "altro" }} />
                </Riga>
              );
            })}
          </div>
        </details>
      )}
      {luoghi.map((x) => (
        <Riga key={x.id} cercaIn={cerca(x.nome, x.comune, x.provincia, TIPO_LUOGO[x.tipo])} titolo={x.nome}
          dettaglio={[TIPO_LUOGO[x.tipo] ?? x.tipo, [x.comune, x.provincia && `(${x.provincia})`].filter(Boolean).join(" "), x.tipo === "location" ? `${usi.get(x.id) ?? 0} Matrimoni` : "", x.maps_url ? "link Maps ✓" : x.indirizzo ? "indirizzo ✓" : ""].filter(Boolean).join(" · ")}>
          <FormLocation l={x} usata={usi.get(x.id) ?? 0} />
        </Riga>
      ))}
    </div>
  );
}

function FormLocation({ l, usata = 0, iniziale }: { l?: Luogo; usata?: number; iniziale?: { nome: string; comune: string; provincia: string; tipo: string } }) {
  const v = l ?? iniziale;
  return (
    <Modulo azione={salvaLocation} className="grid sm:grid-cols-[1fr_1fr_6rem] gap-3 pt-3">
      <input type="hidden" name="id" value={l?.id ?? ""} />
      <Campo etichetta="Nome"><input name="nome" defaultValue={v?.nome ?? ""} required className={inp} /></Campo>
      <Campo etichetta="Comune"><input name="comune" defaultValue={v?.comune ?? ""} className={inp} /></Campo>
      <Campo etichetta="Prov."><input name="provincia" defaultValue={v?.provincia ?? ""} maxLength={2} className={`${inp} uppercase`} /></Campo>
      <Campo etichetta="Tipo">
        <select name="tipo" defaultValue={v?.tipo ?? "location"} className={inp}>{Object.entries(TIPO_LUOGO).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>
      </Campo>
      <div className="sm:col-span-2"><Campo etichetta="Indirizzo (via, civico, CAP)"><input name="indirizzo" defaultValue={l?.indirizzo ?? ""} placeholder="Via Roma 1, 46100" className={inp} /></Campo></div>
      <div className="sm:col-span-3"><Campo etichetta="Link Google Maps (Condividi → Copia link)"><input name="maps_url" type="url" defaultValue={l?.maps_url ?? ""} placeholder="https://maps.app.goo.gl/…" className={inp} /></Campo></div>
      <div className="sm:col-span-3 grid sm:grid-cols-2 gap-3">
        <Campo etichetta="Galleria sul sito (url)"><input name="galleria_url" type="url" defaultValue={l?.galleria_url ?? ""} className={inp} /></Campo>
        <Campo etichetta="Copertina (url immagine)"><input name="copertina_url" type="url" defaultValue={l?.copertina_url ?? ""} className={inp} /></Campo>
      </div>
      {l && usata === 0 && <div className="sm:col-span-3"><Spunta nome="elimina" etichetta="Elimina questa location (non è usata)" /></div>}
    </Modulo>
  );
}

// ---------- Fornitori ----------

type Forn = { id: string; nome: string; categoria: string | null; instagram: string | null; sito: string | null };

async function Fornitori() {
  const supabase = await supabaseSessione();
  const [f, mf] = await Promise.all([
    aPagine<Forn>((da, a) => supabase.from("fornitore").select("id, nome, categoria, instagram, sito").order("nome").order("id").range(da, a)),
    aPagine<{ fornitore_id: string; ruolo: string | null }>((da, a) => supabase.from("matrimonio_fornitore").select("fornitore_id, ruolo").order("matrimonio_id").order("fornitore_id").range(da, a)),
  ]);
  const usi = new Map<string, number>();
  for (const x of mf.data) usi.set(x.fornitore_id, (usi.get(x.fornitore_id) ?? 0) + 1);
  const categorie = [...new Set([...f.data.map((x) => x.categoria), ...mf.data.map((x) => x.ruolo)].filter((x): x is string => !!x))].sort();
  return (
    <div id="elenco-fornitori" className="flex flex-col gap-2">
      <datalist id="categorie-fornitori">{categorie.map((c) => <option key={c} value={c} />)}</datalist>
      <p className="text-sm text-tenue mb-2">Il nome e il profilo Instagram finiscono nei crediti del portfolio. La categoria qui è quella abituale: nel Matrimonio si sceglie il ruolo di quella volta.</p>
      <div className="flex flex-wrap items-center gap-3 mb-2"><Filtro ambito="elenco-fornitori" segnaposto="Cerca fornitore, categoria o profilo" /><span className="text-sm text-tenue">{f.data.length} fornitori</span></div>
      <Riga titolo="+ Nuovo fornitore" cercaIn=""><FormFornitore /></Riga>
      {f.data.map((x) => (
        <Riga key={x.id} cercaIn={cerca(x.nome, x.categoria, x.instagram)} titolo={x.nome}
          dettaglio={[x.categoria, x.instagram && `@${x.instagram}`, `${usi.get(x.id) ?? 0} Matrimoni`].filter(Boolean).join(" · ")}>
          <FormFornitore f={x} usato={usi.get(x.id) ?? 0} />
        </Riga>
      ))}
    </div>
  );
}

function FormFornitore({ f, usato = 0 }: { f?: Forn; usato?: number }) {
  return (
    <Modulo azione={salvaFornitore} className="grid sm:grid-cols-2 gap-3 pt-3">
      <input type="hidden" name="id" value={f?.id ?? ""} />
      <Campo etichetta="Nome"><input name="nome" defaultValue={f?.nome ?? ""} required className={inp} /></Campo>
      <Campo etichetta="Categoria abituale"><input name="categoria" list="categorie-fornitori" defaultValue={f?.categoria ?? ""} className={inp} /></Campo>
      <Campo etichetta="Instagram"><input name="instagram" defaultValue={f?.instagram ? `@${f.instagram}` : ""} placeholder="@profilo" className={inp} /></Campo>
      <Campo etichetta="Sito (url)"><input name="sito" type="url" defaultValue={f?.sito ?? ""} className={inp} /></Campo>
      {f && usato === 0 && <div className="sm:col-span-2"><Spunta nome="elimina" etichetta="Elimina questo fornitore (non è in nessun Matrimonio)" /></div>}
    </Modulo>
  );
}
