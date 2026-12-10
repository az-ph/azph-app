import Link from "next/link";
import { Testata } from "../ui";
import { calendarioCollegato, eventiPeriodo, type EventoVisto } from "@/lib/google/calendario";
import { grigliaMese, meseDa, meseVicino, perGiorno, tipoLavoro } from "@/lib/admin/agenda";
import { oggiRoma } from "@/lib/admin/carica-oggi";

export const dynamic = "force-dynamic";

const GIORNI = ["Lun", "Mar", "Mer", "Gio", "Ven", "Sab", "Dom"];
const nomeMese = (mese: string) => new Intl.DateTimeFormat("it-IT", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${mese}-15T12:00:00Z`));
const giornoEsteso = (g: string) => new Intl.DateTimeFormat("it-IT", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${g}T12:00:00Z`));
const ora = (x: string) => x.slice(11, 16).replace(":", ".");

function orario(e: EventoVisto, g: string): string {
  if (e.tuttoIlGiorno) return "tutto il giorno";
  const da = e.inizio.slice(0, 10) === g ? ora(e.inizio) : "";
  const a = ora(e.fine);
  return da ? `${da}–${a}` : `fino alle ${a}`;
}

/** Colore per i lavori dell'app; gli altri eventi restano neutri. */
function tono(titolo: string): string {
  const t = tipoLavoro(titolo);
  if (t === "WDG") return "bg-accento text-su-accento";
  if (t) return "bg-attivo text-testo";
  return "bg-morbido text-tenue";
}

export default async function Calendario({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const oggi = oggiRoma();
  const mese = meseDa((await searchParams).m, oggi);
  const settimane = grigliaMese(mese);
  const dal = settimane[0][0], al = settimane.at(-1)!.at(-1)!;

  let eventi: EventoVisto[] = [];
  let errore = "";
  if (!calendarioCollegato()) errore = "Il calendario non è collegato (mancano le chiavi di Google su Netlify).";
  else {
    try { eventi = await eventiPeriodo(dal, al); } catch (e) { errore = `Google Calendar non risponde: ${(e as Error).message}`; }
  }
  const mappa = perGiorno(eventi);
  const corrente = mese === oggi.slice(0, 7);
  const giorniElenco = [...mappa.keys()].filter((g) => g.startsWith(mese) && (!corrente || g >= oggi)).sort();

  const nav = (
    <div className="flex gap-2">
      <Link href={`/admin/calendario?m=${meseVicino(mese, -1)}`} className="f-btn" aria-label="Mese precedente">‹</Link>
      {!corrente && <Link href="/admin/calendario" className="f-btn">Oggi</Link>}
      <Link href={`/admin/calendario?m=${meseVicino(mese, 1)}`} className="f-btn" aria-label="Mese successivo">›</Link>
    </div>
  );

  return (
    <>
      <Testata titolo={<span className="capitalize">{nomeMese(mese)}</span>} sotto="Il tuo calendario principale, solo in lettura. Per aggiungere o cambiare un evento usa Google Calendar." azioni={nav} />
      {errore && <p className="mb-5 rounded-xl bg-avviso-fondo text-avviso px-4 py-3 text-sm">{errore}</p>}

      <div className="rounded-2xl border border-bordo bg-pannello overflow-hidden mb-8">
        <div className="grid grid-cols-7 border-b border-bordo text-xs text-tenue">
          {GIORNI.map((g) => <div key={g} className="px-2 py-2 text-center">{g}</div>)}
        </div>
        {settimane.map((s) => (
          <div key={s[0]} className="grid grid-cols-7 border-b border-bordo last:border-b-0">
            {s.map((g) => {
              const l = mappa.get(g) ?? [];
              const fuori = !g.startsWith(mese);
              return (
                <a key={g} href={l.length ? `#g-${g}` : undefined}
                  className={`min-h-16 sm:min-h-28 border-r border-bordo last:border-r-0 p-1.5 flex flex-col gap-1 ${fuori ? "opacity-45" : ""} ${l.length ? "hover:bg-attivo" : ""}`}>
                  <span className={`text-xs tabular-nums self-start px-1.5 py-0.5 rounded-full ${g === oggi ? "bg-accento text-su-accento font-semibold" : "text-tenue"}`}>{Number(g.slice(8))}</span>
                  {/* Su telefono solo pallini, da tablet in su i titoli */}
                  <span className="flex flex-wrap gap-1 sm:hidden">{l.slice(0, 4).map((e) => <span key={e.id + g} className={`size-1.5 rounded-full ${tono(e.titolo).split(" ")[0]}`} />)}</span>
                  <span className="hidden sm:flex flex-col gap-0.5 min-w-0">
                    {l.slice(0, 3).map((e) => (
                      <span key={e.id + g} className={`truncate rounded px-1.5 py-0.5 text-[0.7rem] leading-tight ${tono(e.titolo)}`} title={e.titolo}>
                        {!e.tuttoIlGiorno && e.inizio.startsWith(g) && <span className="tabular-nums mr-1">{ora(e.inizio)}</span>}{e.titolo}
                      </span>
                    ))}
                    {l.length > 3 && <span className="text-[0.7rem] text-tenue px-1">+{l.length - 3} altri</span>}
                  </span>
                </a>
              );
            })}
          </div>
        ))}
      </div>

      <h2 className="titolo text-xl font-semibold mb-3">{corrente ? "Da oggi a fine mese" : "Nel mese"}</h2>
      {giorniElenco.length === 0 ? <p className="text-tenue text-sm">Nessun evento.</p> : (
        <div className="flex flex-col gap-5">
          {giorniElenco.map((g) => (
            <section key={g} id={`g-${g}`} className="scroll-mt-20">
              <h3 className={`text-sm font-medium mb-1.5 capitalize ${g === oggi ? "text-accento" : ""}`}>{g === oggi ? "Oggi · " : ""}{giornoEsteso(g)}</h3>
              <ul className="rounded-xl border border-bordo bg-pannello divide-y divide-bordo">
                {mappa.get(g)!.map((e) => (
                  <li key={e.id + g} className="flex flex-wrap items-baseline gap-x-4 gap-y-0.5 px-4 py-2.5">
                    <span className="w-28 shrink-0 text-sm tabular-nums text-tenue">{orario(e, g)}</span>
                    <span className="min-w-0 flex-1">
                      <span className="font-medium">{e.titolo}</span>
                      {e.luogo && <span className="block text-xs text-tenue truncate">{e.luogo}</span>}
                    </span>
                    {e.scheda ? <Link href={e.scheda} className="text-sm underline underline-offset-4">Scheda</Link>
                      : e.link ? <a href={e.link} target="_blank" rel="noopener noreferrer" className="text-sm text-tenue underline underline-offset-4">Google</a> : null}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
