import { luogoNuovo } from "@/lib/mappe";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import "@fontsource/allison/400.css";
import "./pagina.css";
import { caricaPagina, matrimonioDaToken, registraEvento } from "@/lib/sposi/dati";
import { statoAccesso } from "@/lib/supabase/sessione";
import { calcolaOfferta, piano } from "@/lib/listino/motore";
import { calcolaRate } from "@/lib/sposi/rate";
import { data, ora } from "@/lib/formato";
import { Paragrafi, Evidenzia, Contratto, Euro, euroTesto } from "./testo";
import { Riducibile } from "./riducibile";
import { Indice } from "./indice";
import { Preventivo } from "./preventivo";
import { Piede } from "./piede";
import { ProponiAlbum, SezioneAlbum } from "./album";
import { vociAlbum } from "@/lib/sposi/album";
import { DatiSposi } from "./indirizzi";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Il vostro Matrimonio", robots: { index: false, follow: false } };

const VOCI: Record<string, string> = {
  servizio: "Servizio fotografico", prewedding: "Servizio prematrimoniale", photo_booth: "Photo booth",
  secondo_operatore: "Secondo operatore", memory_box: "Memory box", album: "Album", album_genitori: "Album genitori",
};

type Pagina = Awaited<ReturnType<typeof caricaPagina>>["pagina"];

export default async function PaginaSposi({ params, searchParams }: {
  params: Promise<{ token: string }>; searchParams: Promise<{ confermato?: string }>;
}) {
  const { token } = await params;
  const appenaConfermato = (await searchParams).confermato === "1";
  const mid = await matrimonioDaToken(token);
  if (!mid) notFound();

  const { pagina: p, calcolo } = await caricaPagina(mid);
  if (p.modo === "non_disponibile") {
    return <div id="azp"><div className="azp-carica"><p><b>Pagina non disponibile</b></p>
      <p>Il link potrebbe non essere più attivo. Scrivetemi{p.marchio.email ? <> ad <a href={`mailto:${p.marchio.email}`}>{p.marchio.email as string}</a></> : null}.</p></div></div>;
  }

  // Le visite di Ale (loggato) non contano come aperture degli Sposi.
  const admin = (await statoAccesso()).stato === "admin";
  if (!admin && p.modo === "preventivo") await registraEvento(mid, "apertura").catch(() => {});

  const duo = p.matrimonio.paginaCongiunta;
  const modoCss = p.modo === "preventivo" ? "preventivo" : "sposi";
  const blocco = (k: string) => p.blocchi.find((b) => b.chiave === k);
  const intro = p.blocchi.filter((b) => ["mi-presento", "reportage", "come-lavoro"].includes(b.chiave));
  const servizio = p.modo === "preventivo" ? blocco(duo ? "servizio-duo" : "servizio") : blocco("area-sposi");
  const offerta = p.modo === "preventivo" && calcolo.preventivo ? calcolaOfferta(calcolo.listino, calcolo.preventivo) : null;
  // Presenza ridotta: la scelta tra i due servizi è nel preventivo, sotto la timeline.
  const offertaRidotta = offerta && calcolo.preventivo && calcolo.ridotta
    ? calcolaOfferta(calcolo.listino, calcolo.preventivo, { ridotta: calcolo.ridotta }) : null;
  // Album dopo la consegna: prezzi del preventivo (prezzi speciali compresi), senza le regole della pagina congiunta
  const offertaAlbum = p.propostaAlbum ? vociAlbum(calcolo.listino, calcolo.preventivo) : [];
  const versione = p.preventivo ? `v${String(p.preventivo.versione).padStart(2, "0")}` : "";
  const ricevimento = [p.matrimonio.location, p.matrimonio.luogo].filter(Boolean).join(" - ");
  const datiFissi = (servizio?.dati ?? []) as [string, string][];

  const dati = ([
    ...(p.modo === "preventivo" && p.preventivo
      ? [[duo ? "Proposta" : "Preventivo", `${versione}${p.preventivo.inviato ? ` del ${data(p.preventivo.inviato)}` : ""}`]] : []),
    ...datiFissi.filter(([k]) => k === "Validità"),
    ["Data evento", data(p.matrimonio.dataInizio)],
    ["Ricevimento", ricevimento],
    ...datiFissi.filter(([k]) => k !== "Validità"),
  ] as [string, string][]).filter(([, v]) => v);

  // Preventivo: versione e validità in una riga sotto il prezzo; gli altri dati dell'istanza diventano voci dell'elenco.
  const validita = datiFissi.find(([k]) => k === "Validità")?.[1];
  const rigaPreventivo = p.modo === "preventivo" && p.preventivo
    ? [`${duo ? "Proposta" : "Preventivo"} ${versione}${p.preventivo.inviato ? ` del ${data(p.preventivo.inviato)}` : ""}`,
       validita ? `${duo ? "valida" : "valido"} ${validita}` : ""].filter(Boolean).join(" · ")
    : "";
  const altriDati = datiFissi.filter(([k]) => k !== "Validità");

  // Indice per il telefono: solo le sezioni presenti nella pagina.
  const indice: [string, string][] = p.modo === "preventivo" ? [
    ...(intro[0] ? [[`azp-${intro[0].chiave}`, "Chi sono"] as [string, string]] : []),
    ["azp-photo", "Photo"],
    ...(offertaRidotta ? [["azp-servizio", "Servizio"] as [string, string]] : []),
    ...(offerta?.voci.some((v) => ["extra", "prewedding", "omaggio"].includes(v.categoria)) ? [["azp-opzionali", "Opzionali"] as [string, string]] : []),
    ...(offerta?.voci.some((v) => v.categoria === "album") ? [["azp-album", "Album"] as [string, string]] : []),
    ...(!duo && offerta?.voci.some((v) => v.categoria === "video-base") ? [["azp-video", "Video"] as [string, string]] : []),
    ...((blocco("recensioni")?.citazioni?.length ?? 0) > 0
      ? [["azp-recensioni", blocco("recensioni")?.sopratitolo ?? "Recensioni"] as [string, string]] : []),
    ["azp-conferma", "Conferma"],
  ] : [];

  return (
    <div id="azp" data-modo={modoCss} data-duo={duo ? "1" : undefined}>
      <header className="hero">
        {p.marchio.motto && (
          <p className="motto">{(p.marchio.motto as string).split("\n").map((r, i) => <span key={i}>{i > 0 && <br />}{r}</span>)}</p>
        )}
        {p.matrimonio.copertina && (
          <div className="wrap"><div className="cornice quadra">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={p.matrimonio.copertina} alt="" referrerPolicy="no-referrer" />
          </div></div>
        )}
        <div className="firma-riga">
          {p.marchio.logo_url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img className="logo" src={p.marchio.logo_url as string} alt={(p.marchio.nome as string) ?? ""} referrerPolicy="no-referrer" />
          )}
          <div className="badges">
            {((p.marchio.badges as string[] | undefined) ?? []).map((u) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={u} src={u} alt="Premio Matrimonio.com" referrerPolicy="no-referrer" />
            ))}
          </div>
        </div>
        <div className="nomi">{p.nomi}</div>
        <div className="data">Wedding day | {data(p.matrimonio.dataInizio)}{p.modo === "preventivo" && versione ? ` - ${versione}` : ""}</div>
      </header>

      {appenaConfermato && p.modo === "sposi" && (
        <section className="grazie" id="azp-grazie" role="status">
          <div className="wrap">
            <h2>Grazie, il Matrimonio è confermato</h2>
            <p>La data è vostra! Vi ho mandato una mail con il riepilogo. Da questo stesso link trovate sempre timeline, servizi e pagamenti aggiornati: salvatelo tra i preferiti.</p>
            <a className="cta" href={`/${token}`}>Vai alla vostra area Sposi</a>
          </div>
        </section>
      )}

      {p.modo === "preventivo" && indice.length > 1 && (
        <Indice voci={indice} />
      )}

      {p.modo === "preventivo" && intro.map((b) => (
        <section key={b.chiave} id={`azp-${b.chiave}`} className={b.banda ? "banda" : undefined}>
          <div className="wrap prosa">
            {b.sopratitolo && <p className="sez">{b.sopratitolo}</p>}
            {b.titolo && <h2>{b.titolo}</h2>}
            <Riducibile>
              <Paragrafi testo={b.corpo} />
              {b.passi && <ol className="passi">{b.passi.map(([t, d], i) => <li key={i}><b>{t}</b><p>{d}</p></li>)}</ol>}
            </Riducibile>
            {b.gallerie && p.matrimonio.gallerie.length > 0 && (
              <div className="gallerie">
                {p.matrimonio.gallerie.map((g) => <a key={g.url} className="btn-gal" href={g.url} target="_blank" rel="noopener noreferrer">{g.titolo}</a>)}
              </div>
            )}
          </div>
        </section>
      ))}

      <section id="azp-photo" className="verde">
        <div className="wrap">
          {servizio?.sopratitolo && <p className="sez">{servizio.sopratitolo}</p>}
          {servizio?.titolo && <h2>{servizio.titolo}</h2>}
          {p.matrimonio.galleriaSposi && (
            <div className="gallerie" style={{ margin: "0 0 1.5rem" }}>
              <a className="btn-gal" href={p.matrimonio.galleriaSposi} target="_blank" rel="noopener noreferrer">Apri la vostra galleria UpYourShoot</a>
            </div>
          )}
          {p.modo === "preventivo" ? (
            <div className="prosa larga"><Paragrafi testo={servizio?.corpo} /></div>
          ) : (
            <div className="photo-grid">
              <div className="prosa"><Paragrafi testo={servizio?.corpo} /></div>
              <dl className="dati">{dati.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
            </div>
          )}
        </div>
        {(p.modo === "preventivo" || p.timeline.length > 0) && <div className="blocco-verde" id="azp-timeline">
          <div className="wrap">
            {p.timeline.length > 0 && (
              <ul className="tl">
                {p.timeline.map((t, i) => {
                  const prima = p.timeline.slice(0, i).reverse().find((x) => x.luogo)?.luogo;
                  return (
                    <li key={i}><span className="ora">{ora(t.ora)}</span>
                      <span>{t.fase}{t.luogo ? ` | ${t.luogo}` : ""}
                        {luogoNuovo(t.luogo, prima) && t.mappa && (
                          <a className="mappa" href={t.mappa} target="_blank" rel="noopener noreferrer" aria-label={`Apri ${t.luogo} in Google Maps`} title="Apri in Google Maps">
                            <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path fill="currentColor" d="M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z"/></svg>
                          </a>
                        )}
                        {t.nota && <span className="nota">{t.nota}</span>}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
            {p.modo === "preventivo" && (servizio?.inclusi || altriDati.length > 0) && (
              <ul className="inclusi">
                {(servizio?.inclusi ?? []).map((x, i) => <li key={i}><Evidenzia testo={x} /></li>)}
                {altriDati.map(([k, v]) => <li key={k}><b>{k}</b>: {v}</li>)}
              </ul>
            )}
            {p.modo === "preventivo" && (
              <div className="chiusura-servizio">
                {offerta && !duo && !offertaRidotta && (
                  <div className="box-servizio">
                    {servizio?.voce_prezzo && <p className="voce">{servizio.voce_prezzo}</p>}
                    <div className="prezzo">
                      {offerta.servizio.barrato > 0 && <span className="barrato">{euroTesto(offerta.servizio.barrato)}</span>}
                      <Euro centesimi={offerta.servizio.prezzo} />
                    </div>
                    {rigaPreventivo && <p className="riga-preventivo">{rigaPreventivo}</p>}
                  </div>
                )}
                {(duo || offertaRidotta) && rigaPreventivo && <p className="riga-preventivo">{rigaPreventivo}</p>}
              </div>
            )}
          </div>
        </div>}
      </section>

      {offerta && calcolo.preventivo && (
        <Preventivo
          token={token}
          offerta={offerta}
          ridotta={offertaRidotta ? {
            offerta: offertaRidotta,
            blocco: blocco(calcolo.ridotta?.blocco ?? "servizio-ridotto"),
            completo: { voce: servizio?.voce_prezzo ?? "Servizio completo", inclusi: servizio?.inclusi ?? [] },
          } : null}
          servizioSenzaVideo={duo ? calcolaOfferta(calcolo.listino, calcolo.preventivo, { conVideo: false }).servizio.prezzo : null}
          preselezione={p.preventivo?.preselezione ?? []}
          sposi={p.sposi}
          blocchi={{ opzionali: blocco("opzionali"), album: blocco("album"), video: blocco("video"), recensioni: blocco("recensioni") }}
          urlRecensioni={p.urlRecensioni}
          contratto={p.contratto?.testo ?? ""}
          videomaker={p.matrimonio.videomaker}
          urlPrivacy={(p.marchio.url_privacy as string | undefined) ?? ""}
        />
      )}

      {p.modo === "preventivo" && !offerta && (
        <section className="conferma"><div className="wrap">
          <h2>Il vostro preventivo</h2>
          <p>Il preventivo è in preparazione: ve lo mando a breve. Per qualsiasi cosa scrivetemi pure.</p>
        </div></section>
      )}

      {p.propostaAlbum && offertaAlbum.length > 0 && (
        <ProponiAlbum token={token} testi={p.propostaAlbum} voci={offertaAlbum} />
      )}
      {p.album && <SezioneAlbum token={token} a={p.album} galleria={p.matrimonio.galleriaSposi} solaLettura={p.solaLettura} />}
      {(p.modo === "sposi" || p.modo === "chiuso") && <AreaSposi p={p} />}
      {(p.modo === "sposi" || p.modo === "chiuso") && (
        <DatiSposi token={token} modificabile={p.modo === "sposi"} sposi={p.sposi} />
      )}

      <Piede marchio={p.marchio} zone={p.zone} />
    </div>
  );
}

/** Ordine delle voci quando non ci sono le righe della conferma (Matrimoni importati dal foglio). */
const ORDINE = ["servizio", "prewedding", "secondo_operatore", "photo_booth", "memory_box", "album", "album_genitori"];

/** Righe del riepilogo: quelle salvate alla conferma (con omaggi e prezzi di allora), altrimenti gli importi per voce. */
function righeServizi(p: Pagina): { voce: string; importo: number }[] {
  const salvate = p.preventivo?.righe ?? [];
  if (salvate.length) return [...salvate, ...p.righeAlbum];
  const pos = (v: string) => (ORDINE.indexOf(v) + 1 || 99);
  return [...p.importi].sort((a, b) => pos(a.voce) - pos(b.voce)).map((x) => ({ voce: VOCI[x.voce] ?? x.voce, importo: x.importo }));
}

function AreaSposi({ p }: { p: Pagina }) {
  const perVoce = Object.fromEntries(p.importi.map((x) => [x.voce, x.importo]));
  const pi = piano(perVoce);
  const rate = Object.fromEntries(calcolaRate(perVoce, p.pagamenti, p.matrimonio.dataInizio).map((r) => [r.tipo, r]));
  const fatto = (t: string) => (rate[t] && rate[t].incassato >= rate[t].dovuto && rate[t].dovuto > 0 ? "fatto" : undefined);
  return (
    <>
      <section id="azp-pagamenti">
        <div className="wrap">
          <p className="sez">Riepilogo</p>
          <h2>Servizi e pagamenti</h2>
          <ul className="riepilogo">
            {righeServizi(p).map((x, i) => (
              <li key={x.voce + i}><span>{x.voce}</span><span>{x.importo ? euroTesto(x.importo) : "Omaggio"}</span></li>
            ))}
            <li className="tot"><span>Totale</span><span><Euro centesimi={pi.totale} /></span></li>
          </ul>
          <div className="pag">
            <div className={fatto("acconto")}>
              <b>Acconto</b>{rate.acconto.dovuto === Math.round(pi.servizi / 2) ? "50% dei servizi, al kick-off meeting" : "versato"}<div className="imp"><Euro centesimi={rate.acconto.dovuto} /></div>{fatto("acconto") && <span className="pagato">✓ Pagato</span>}
            </div>
            <div className={fatto("saldo")}>
              <b>Saldo</b>alla consegna delle foto<div className="imp"><Euro centesimi={rate.saldo.dovuto} /></div>{fatto("saldo") && <span className="pagato">✓ Pagato</span>}
            </div>
            {pi.album > 0 && (
              <div className={fatto("album")}>
                <b>Album</b>alla consegna dell’album<div className="imp"><Euro centesimi={pi.album} /></div>{fatto("album") && <span className="pagato">✓ Pagato</span>}
              </div>
            )}
          </div>
          {p.marchio.iban && (
            <div className="bonifico">
              Bonifico a <b>{p.marchio.intestatario as string}</b><br />
              IBAN <code>{p.marchio.iban as string}</code><br />
              Causale: Matrimonio del {data(p.matrimonio.dataInizio)} - {p.nomi}
            </div>
          )}
        </div>
      </section>
      {p.contratto && (
        <section>
          <div className="wrap">
            <p className="sez">Documenti</p>
            <h2>Contratto</h2>
            <details style={{ background: "var(--tinta)" }}>
              <summary>Leggi le condizioni del servizio</summary>
              <Contratto testo={p.contratto.testo} />
            </details>
          </div>
        </section>
      )}
    </>
  );
}
