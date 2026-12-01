import Link from "next/link";
import { euroBreve } from "@/lib/formato";
import { MESI, NOME_TIPO, TIPI, type Anno } from "@/lib/admin/anni";

/** Home: Matrimoni dell'anno in corso e dei due successivi, mese per mese. Un mese porta all'elenco filtrato. */
export function AnniMatrimoni({ anni, meseCorrente, annoCorrente }: { anni: Anno[]; meseCorrente: number; annoCorrente: number }) {
  const max = Math.max(1, ...anni.flatMap((a) => a.mesi.map((m) => m.confermati + m.preventivi)));
  return (
    <section className="f-carta p-5 mt-4">
      <h2 className="text-[0.9375rem] font-semibold mb-4">Matrimoni per anno</h2>
      <div className="flex flex-col gap-6">
        {anni.map((a) => (
          <div key={a.anno}>
            <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 mb-2">
              <span className="titolo text-xl tabular-nums">{a.anno}</span>
              <span className="text-sm"><b className="tabular-nums">{a.confermati}</b> confermati</span>
              <span className="text-sm text-tenue"><span className="tabular-nums">{a.preventivi}</span> preventivi aperti</span>
            </div>
            {a.importi > 0 && (
              <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm mb-2.5">
                <span><span className="text-tenue">Totale</span> <b className="tabular-nums">{euroBreve(a.importi)}</b></span>
                {TIPI.filter((t) => a.perTipo[t] > 0).map((t) => (
                  <span key={t}><span className="text-tenue">{NOME_TIPO[t]}</span> <span className="tabular-nums">{euroBreve(a.perTipo[t])}</span></span>
                ))}
                {a.mediaServizio != null && <span><span className="text-tenue">Media servizio</span> <span className="tabular-nums">{euroBreve(a.mediaServizio)}</span></span>}
                {a.senzaServizio > 0 && <span className="text-avviso">{a.senzaServizio} senza prezzo del servizio</span>}
              </div>
            )}
            <div className="grid grid-cols-6 sm:grid-cols-12 gap-1.5">
              {a.mesi.map((m, i) => {
                const passato = a.anno === annoCorrente && i < meseCorrente;
                const n = m.confermati + m.preventivi;
                return (
                  <Link key={i} href={`/admin/matrimoni?q=${encodeURIComponent(`${MESI[i]} ${a.anno}`)}`}
                    title={`${MESI[i]} ${a.anno}: ${m.confermati} confermati, ${m.preventivi} preventivi aperti`}
                    className={`rounded-[10px] border border-bordo px-1.5 pt-1.5 pb-1 flex flex-col gap-1 hover:border-testo ${passato ? "opacity-50" : ""}`}>
                    <span className="text-[0.6875rem] text-tenue uppercase tracking-wide">{MESI[i].slice(0, 3)}</span>
                    <span className="flex items-end gap-0.5 h-10" aria-hidden="true">
                      <span className="w-full rounded-sm bg-[var(--f-accento)]" style={{ height: `${(m.confermati / max) * 100}%` }} />
                      <span className="w-full rounded-sm border border-[var(--f-accento)] border-dashed" style={{ height: `${(m.preventivi / max) * 100}%` }} />
                    </span>
                    <span className="text-xs tabular-nums">{n ? <><b>{m.confermati}</b>{m.preventivi ? <span className="text-tenue"> +{m.preventivi}</span> : null}</> : <span className="text-tenue">—</span>}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      <p className="text-xs text-tenue mt-4">Importi dei confermati, video escluso (è del videomaker); extra = photo booth, prematrimoniale, memory box, chiavette e altro. Pieno = confermati (Chiusi compresi) · tratteggio e &quot;+&quot; = preventivi aperti · un mese apre l&apos;elenco di quel mese.</p>
    </section>
  );
}
