import Link from "next/link";
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { supabaseSessione } from "@/lib/supabase/sessione";
import { data, dataEstesa, euro, euroBreve } from "@/lib/formato";
import { STATI, etichettaFonte, nomiBrevi, nomiCompleti, unisciFonti } from "@/lib/admin/stati";
import { calcolaOfferta, type Categoria, type ConfigRidotta } from "@/lib/listino/motore";
import { applicaFissato } from "@/lib/listino/fissato";
import { listinoDaRighe, preventivoDaRiga } from "@/lib/sposi/dati";
import { eliminaIncasso, registraIncasso, riallineaListino, rigeneraLink, salvaDati, salvaImporto, salvaFornitoriMatrimonio, salvaPreventivo, salvaTimeline, segnaInviato, confermaFuoriApp } from "../azioni";
import { EditorFornitori } from "../fornitori";
import { SchedeMobili } from "../schede-mobili";
import { aPagine } from "@/lib/supabase/pagine";
import { calcolaRate } from "@/lib/sposi/rate";
import { aEditor, compilaScaletta, scalettaPerFormula, type Scaletta } from "@/lib/admin/timeline";
import { luogoCasa } from "@/lib/admin/preparativi";
import { EditorTimeline } from "../timeline";
import { CopiaLink, Modulo } from "../modulo";
import { AvvisoData } from "../avviso-data";
import { localeRoma } from "@/lib/google/calendario";
import { Messaggi } from "../messaggi";
import { MESSAGGI, messaggioSuggerito, preparaMessaggi } from "@/lib/admin/messaggi";
import { aggiornaContatto, eliminaContatto, registraContatto } from "../messaggi-azioni";
import { stileDaColori } from "@/lib/mail/testo";
import { SceltaLocation } from "../scelta-location";
import { Campo, Riquadro, Spunta, inp, CampiIndirizzo } from "../campi";
import { supabaseServizio } from "@/lib/supabase/server";
import { BUCKET_ALBUM } from "@/lib/sposi/dati";
import { STATI_RECENSIONE } from "@/lib/admin/carica-oggi";
import { STATI_PROPOSTA, faseAlbum, tipoAlbum, testoCopertina, type BloccoAlbum, type RigaAlbum } from "@/lib/sposi/album";
import { salvaAlbum } from "../album-azioni";
import { CaricaAnteprima } from "../carica-anteprima";
import { Kpi, PillStato, Testata, giorniDa } from "../../ui";

const SCHEDE = [
  { k: "dati", t: "Sposi e dati" },
  { k: "preventivo", t: "Preventivo" },
  { k: "timeline", t: "Timeline" },
  { k: "fornitori", t: "Fornitori" },
  { k: "pagamenti", t: "Pagamenti" },
  { k: "album", t: "Album" },
  { k: "messaggi", t: "Messaggi" },
  { k: "attivita", t: "Attività" },
] as const;

type Params = { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> };

export default async function SchedaMatrimonio({ params, searchParams }: Params) {
  const { id } = await params;
  const tab = (await searchParams).tab ?? "dati";
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const supabase = await supabaseSessione();

  const [m, sposi, prev, link, listino, location, videomaker, timeline, pagamenti, importi, eventi, fontiUsate, imp, bRidotto, bSenza] = await Promise.all([
    supabase.from("matrimonio").select("id, codice_id, stato, fonte, kickoff_il, data_inizio, data_fine, ora_inizio, ora_fine, location_id, preparativi, formula_id, note_private, galleria_url, copertina_url, link_upyourshoot, foto_consegnate_il, album_proposto_il, recensione_ricevuta, recensione_chiesta_il, recensione_saltata, memory_box_consegnata, memory_box_consegnata_il, pagina_congiunta, videomaker_id, esempio").eq("id", id).maybeSingle(),
    supabase.from("sposo").select("ordine, nome, telefono, email, codice_fiscale, indirizzo, indirizzo_preparativi, instagram, consenso_promo").eq("matrimonio_id", id).order("ordine"),
    supabase.from("preventivo").select("id, versione, opzioni, prezzi_speciali, preselezione, scelte, totale, inviato_il, confermato_il, confermato_fuori, righe_confermate, note_cliente, listino_fissato").eq("matrimonio_id", id).order("versione", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("link_sposi").select("token").eq("matrimonio_id", id).is("revocato_il", null).order("creato_il", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("voce_listino").select("id, codice, categoria, voce, descrizione, prezzo, prezzo_barrato, gruppo, collegata_a, solo_se, riepilogo, collaboratore, attiva").order("ordine"),
    supabase.from("location").select("id, nome, comune").eq("tipo", "location").order("nome"),
    supabase.from("collaboratore").select("id, nome, codice, telefono").eq("ruolo", "videomaker").order("nome"),
    supabase.from("timeline").select("giorno, ordine, ora, fase, luogo, nota, nota_riservata, nota_privata").eq("matrimonio_id", id).order("giorno").order("ordine"),
    supabase.from("pagamento").select("id, tipo, importo, scadenza, pagato_il, note").eq("matrimonio_id", id).order("pagato_il", { nullsFirst: false }),
    supabase.from("importo").select("voce, importo").eq("matrimonio_id", id),
    supabase.from("evento_pagina").select("tipo, dettaglio, avvenuto_il").eq("matrimonio_id", id).order("avvenuto_il", { ascending: false }).limit(60),
    supabase.from("matrimonio").select("fonte").not("fonte", "is", null),
    supabase.from("impostazioni").select("fonti").maybeSingle(),
    supabase.from("blocco_pagina").select("dati").eq("chiave", "servizio-ridotto").maybeSingle(),
    supabase.from("blocco_pagina").select("dati").eq("chiave", "servizio-senza-preparativi").maybeSingle(),
  ]);
  if (!m.data) notFound();
  const datiRidotto = (bRidotto.data?.dati ?? {}) as { codice?: string; consente?: string[] };
  // Prezzi fissati del Matrimonio al posto del listino di oggi (se il preventivo li ha già copiati).
  const righeListino = prev.data?.listino_fissato
    ? applicaFissato(listino.data ?? [], prev.data.listino_fissato) : (listino.data ?? []).filter((r) => r.attiva);
  const ridotta: ConfigRidotta | null = datiRidotto.codice ? { codice: datiRidotto.codice, consente: datiRidotto.consente ?? [] } : null;
  const senzaPrep = (bSenza.data?.dati ?? {}) as { coppie?: Record<string, string>; etichetta?: string };
  const mat = m.data;
  const fonti = unisciFonti(imp.data?.fonti, (fontiUsate.data ?? []).map((x) => x.fonte), mat.fonte);
  const s = sposi.data ?? [];
  const h = await headers();
  const base = process.env.URL || `https://${h.get("host") ?? ""}`;
  const urlSposi = link.data ? `${base}/${link.data.token}` : null;
  // Aperta dall'admin sullo stesso dominio: la sessione la esclude dal conteggio delle aperture
  const apriSposi = link.data ? `/${link.data.token}` : null;
  const tel = s.find((x) => x.telefono)?.telefono?.replace(/[^\d+]/g, "");

  const luogo = (location.data ?? []).find((l) => l.id === mat.location_id);
  const aperture = (eventi.data ?? []).filter((e) => e.tipo === "apertura");
  const tocchi = (eventi.data ?? []).filter((e) => e.tipo === "selezione" || e.tipo === "deselezione").length;
  const rate = calcolaRate(Object.fromEntries((importi.data ?? []).map((x) => [x.voce, x.importo])), pagamenti.data ?? [], mat.data_inizio);
  const dovuto = rate.reduce((t, r) => t + r.dovuto, 0);
  const incassato = rate.reduce((t, r) => t + Math.min(r.dovuto, r.incassato), 0);
  const gg = giorniDa(mat.data_inizio);
  const p = prev.data;
  const icona = (d: string) => <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d={d} /></svg>;

  return (
    <div>
      <Testata
        sopra={<><Link href="/admin/matrimoni" className="hover:text-testo">Matrimoni</Link> <span aria-hidden="true">/</span> <span className="tabular-nums">{mat.codice_id}</span></>}
        titolo={nomiCompleti(s) || "Senza nomi"}
        extra={<PillStato stato={mat.stato} />}
        sotto={[mat.data_inizio ? `${dataEstesa(mat.data_inizio)}` : "Data da definire", luogo ? `${luogo.nome}${luogo.comune ? `, ${luogo.comune}` : ""}` : null, mat.fonte ? `fonte ${etichettaFonte(fonti.find((f) => f.codice === mat.fonte) ?? { codice: mat.fonte, nome: mat.fonte })}` : null].filter(Boolean).join(" · ")}
        azioni={<>
          {urlSposi && <CopiaLink url={urlSposi} />}
          {tel && <a href={`https://wa.me/${tel.replace(/^\+/, "").replace(/^(?!39)(\d{9,10})$/, "39$1")}`} target="_blank" rel="noopener noreferrer" className="f-btn">{icona("M4 20l1.3-3.9A8 8 0 1 1 8 19.3z")}WhatsApp</a>}
          {apriSposi && <a href={apriSposi} target="_blank" rel="noopener noreferrer" className="f-btn f-btn-pieno">Apri pagina Sposi ↗</a>}
        </>}
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-7">
        <Kpi etichetta="Al Matrimonio" valore={gg == null ? "—" : gg > 0 ? `${gg} gg` : gg === 0 ? "Oggi" : "Fatto"} nota={data(mat.data_inizio) || "data da definire"} />
        <Kpi etichetta="Pagina Sposi" valore={`${aperture.length} ${aperture.length === 1 ? "apertura" : "aperture"}`}
          nota={aperture[0] ? `ultima ${data(aperture[0].avvenuto_il)}` : "mai aperta"} tono={aperture.length ? "ok" : undefined} />
        <Kpi etichetta="Preventivo" valore={!p ? "—" : p.confermato_il ? "Confermato" : p.inviato_il ? "Inviato" : "Da inviare"}
          nota={!p ? "nessuno" : p.confermato_il ? `il ${data(p.confermato_il)}` : p.inviato_il ? `il ${data(p.inviato_il)} · ${tocchi} opzioni toccate` : `versione ${p.versione}`}
          tono={p?.confermato_il ? "ok" : p && !p.inviato_il ? "avviso" : undefined} />
        <Kpi etichetta="Pagamenti" valore={dovuto ? euroBreve(incassato) : "—"} nota={dovuto ? (incassato >= dovuto ? "tutto incassato" : `di ${euroBreve(dovuto)}`) : "dopo la conferma"} tono={dovuto && incassato >= dovuto ? "ok" : undefined} />
      </div>

      <SchedeMobili schede={SCHEDE} attiva={tab} />
      <div className="hidden lg:block mb-6">
        <nav className="f-schede" aria-label="Schede">
          {SCHEDE.map((x) => (
            <Link key={x.k} href={`?tab=${x.k}`} aria-current={tab === x.k ? "page" : undefined}>{x.t}</Link>
          ))}
        </nav>
      </div>

      {tab === "dati" && (
        <Modulo barra azione={salvaDati} className="flex flex-col gap-4">
          <input type="hidden" name="id" value={mat.id} />
          <Riquadro titolo="Il Matrimonio">
            <div className="grid sm:grid-cols-2 gap-4">
              <Campo etichetta="Stato">
                <select name="stato" defaultValue={mat.stato} className={inp}>{STATI.map((x) => <option key={x.valore} value={x.valore}>{x.etichetta}</option>)}</select>
              </Campo>
              <Campo etichetta="Location">
                <SceltaLocation location={location.data ?? []} iniziale={mat.location_id ?? ""} className={inp} />
              </Campo>
              <div className="flex flex-col gap-2"><Campo etichetta="Data"><input type="date" name="data_inizio" defaultValue={mat.data_inizio ?? ""} className={inp} /></Campo>{mat.stato.startsWith("qte") && <AvvisoData escludi={mat.id} iniziale={mat.data_inizio ?? ""} />}</div>
              <Campo etichetta="Ora inizio"><input type="time" name="ora_inizio" defaultValue={mat.ora_inizio?.slice(0, 5) ?? ""} className={inp} /></Campo>
              <Campo etichetta="Data fine (più giorni)"><input type="date" name="data_fine" defaultValue={mat.data_fine ?? ""} className={inp} /></Campo>
              <Campo etichetta="Ora fine"><input type="time" name="ora_fine" defaultValue={mat.ora_fine?.slice(0, 5) ?? ""} className={inp} /></Campo>
              <Campo etichetta="Fonte">
                <select name="fonte" defaultValue={mat.fonte ?? ""} className={inp}><option value="">—</option>{fonti.map((f) => <option key={f.codice} value={f.codice}>{etichettaFonte(f)}</option>)}</select>
              </Campo>
              <Campo etichetta="Videomaker">
                <select name="videomaker_id" defaultValue={mat.videomaker_id ?? ""} className={inp}>
                  <option value="">—</option>
                  {(videomaker.data ?? []).map((v) => <option key={v.id} value={v.id}>{v.codice ? `${v.codice} · ` : ""}{v.nome}</option>)}
                </select>
              </Campo>
              <Campo etichetta="Kick-off meeting (crea [KOM] in calendario)"><input type="datetime-local" name="kickoff_il" defaultValue={mat.kickoff_il ? localeRoma(mat.kickoff_il) : ""} className={inp} /></Campo>
              <Campo etichetta="Foto consegnate il (si segna uscendo da Lightroom)"><input type="date" name="foto_consegnate_il" defaultValue={mat.foto_consegnate_il ?? ""} className={inp} /></Campo>
              {(importi.data ?? []).some((x) => x.voce === "memory_box") || mat.memory_box_consegnata ? (
                <Campo etichetta="Memory box consegnata">
                  <span className="flex items-center gap-3">
                    <input type="checkbox" name="memory_box_consegnata" value="1" defaultChecked={mat.memory_box_consegnata} aria-label="Memory box consegnata" />
                    <input type="date" name="memory_box_consegnata_il" defaultValue={mat.memory_box_consegnata_il ?? ""} className={inp} aria-label="Consegnata il" />
                  </span>
                </Campo>
              ) : <Campo etichetta="Memory box"><span className="text-sm text-tenue">non è nel pacchetto</span></Campo>}
              <Campo etichetta={`Recensione${mat.recensione_chiesta_il ? ` (richiesta il ${data(mat.recensione_chiesta_il)})` : ""}`}>
                <select name="recensione" defaultValue={mat.recensione_saltata ? "salta" : mat.recensione_ricevuta ? "fatta" : mat.recensione_chiesta_il ? "richiesta" : ""} className={inp}>
                  <option value="">Da chiedere</option><option value="richiesta">Richiesta</option><option value="fatta">Fatta</option><option value="salta">Salta (non la chiedo)</option>
                </select>
              </Campo>
            </div>
          </Riquadro>
          <Riquadro titolo="Note private" azione={<span className="text-xs text-tenue">mai visibili agli Sposi</span>}>
            <textarea name="note_private" rows={5} defaultValue={mat.note_private ?? ""} className={inp} aria-label="Note private" />
          </Riquadro>
          <div className="grid lg:grid-cols-2 gap-4">
            {[1, 2].map((o) => {
              const x = s.find((y) => y.ordine === o);
              return (
                <Riquadro key={o} titolo={`Sposa/o ${o}`} azione={x?.consenso_promo ? <span className="f-pill bg-ok-fondo text-ok">consenso foto ✓</span> : null}>
                  <div className="grid sm:grid-cols-2 gap-4">
                    <Campo etichetta="Nome e cognome" largo><input name={`s${o}_nome`} defaultValue={x?.nome ?? ""} className={inp} autoComplete="off" /></Campo>
                    <Campo etichetta="Telefono"><input name={`s${o}_telefono`} defaultValue={x?.telefono ?? ""} className={inp} autoComplete="off" /></Campo>
                    <Campo etichetta="Email"><input name={`s${o}_email`} defaultValue={x?.email ?? ""} className={inp} autoComplete="off" /></Campo>
                    <Campo etichetta="Codice fiscale"><input name={`s${o}_codice_fiscale`} defaultValue={x?.codice_fiscale ?? ""} maxLength={16} className={`${inp} uppercase`} autoComplete="off" /></Campo>
                    <CampiIndirizzo etichetta="Residenza" nome={`s${o}_indirizzo`} valore={x?.indirizzo ?? null} />
                    <CampiIndirizzo etichetta="Indirizzo preparativi" nome={`s${o}_indirizzo_preparativi`} valore={x?.indirizzo_preparativi ?? null} nota="Vuoto se si preparano in location" />
                    <div className="sm:col-span-2"><Spunta nome={`s${o}_consenso_promo`} etichetta="Consenso all'uso promozionale delle foto (dato dagli Sposi)" attiva={x?.consenso_promo} /></div>
                    <Campo etichetta="Instagram (per i social, se c'è)"><input name={`s${o}_instagram`} defaultValue={x?.instagram ? `@${x.instagram}` : ""} placeholder="@profilo" className={inp} autoComplete="off" /></Campo>
                  </div>
                </Riquadro>
              );
            })}
          </div>
          <div className="grid gap-4">
            <Riquadro titolo="Pagina Sposi">
              <div className="grid gap-4">
                <Campo etichetta="Gallerie (una per riga: Titolo | url)"><textarea name="galleria_url" rows={2} defaultValue={mat.galleria_url ?? ""} className={inp} /></Campo>
                <Campo etichetta="Copertina (url immagine)"><input name="copertina_url" defaultValue={mat.copertina_url ?? ""} className={inp} /></Campo>
                <Campo etichetta="Galleria UpYourShoot degli Sposi (dopo la consegna)"><input name="link_upyourshoot" type="url" defaultValue={mat.link_upyourshoot ?? ""} className={inp} /></Campo>
              </div>
            </Riquadro>
          </div>
        </Modulo>
      )}

      {tab === "preventivo" && <SchedaPreventivo mat={mat} prev={prev.data} listinoRighe={righeListino} listinoOggi={listino.data ?? []} urlSposi={apriSposi} ridotta={ridotta} senzaPrep={senzaPrep} />}

      {tab === "timeline" && <SchedaTimeline mid={mat.id} righe={timeline.data ?? []} sposi={s}
        formula={righeListino.find((v) => v.id === mat.formula_id)?.codice ?? null} location={luogo ? `${luogo.nome}${luogo.comune ? ` - ${luogo.comune}` : ""}` : ""} />}

      {tab === "fornitori" && <SchedaFornitori mid={mat.id} location={luogo?.nome ?? null} />}

      {tab === "pagamenti" && (
        <SchedaPagamenti mid={mat.id} dataMatrimonio={mat.data_inizio} importi={importi.data ?? []} incassi={pagamenti.data ?? []} />
      )}

      {tab === "album" && (
        <SchedaAlbum mid={mat.id} stato={mat.stato} scelte={prev.data?.scelte ?? []} importi={importi.data ?? []} />
      )}

      {tab === "messaggi" && (
        <SchedaMessaggi mat={mat} sposi={s} prev={prev.data} listinoRighe={righeListino} videomaker={videomaker.data ?? []} urlSposi={urlSposi}
          importoAlbum={(importi.data ?? []).find((x) => x.voce === "album")?.importo ?? 0} />
      )}

      {tab === "attivita" && (
        <AttivitaPagina eventi={eventi.data ?? []} />
      )}

      {link.data && (
        <form action={rigeneraLink} className="mt-14 pt-5 border-t border-bordo text-xs text-tenue">
          <input type="hidden" name="matrimonio_id" value={mat.id} />
          <button className="underline underline-offset-2 hover:text-errore">Rigenera il link Sposi</button> · il link attuale smette di funzionare
        </form>
      )}
    </div>
  );
}

type RigaListino = {
  id: string; codice: string; categoria: string; voce: string; descrizione: string | null; prezzo: number; prezzo_barrato: number | null;
  gruppo: string | null; collegata_a: string | null; solo_se: string | null; riepilogo: string | null; collaboratore: string | null; attiva: boolean;
};

function SchedaPreventivo({ mat, prev, listinoRighe, listinoOggi, urlSposi, ridotta, senzaPrep }: {
  mat: { id: string; formula_id: string | null; pagina_congiunta: boolean; esempio: boolean };
  prev: {
    id: string; versione: number; opzioni: unknown; prezzi_speciali: unknown; preselezione: string[]; scelte: string[]; totale: number | null;
    inviato_il: string | null; confermato_il: string | null; confermato_fuori: string | null; righe_confermate: unknown; note_cliente: string | null;
    listino_fissato: unknown;
  } | null;
  listinoRighe: RigaListino[]; listinoOggi: RigaListino[]; urlSposi: string | null; ridotta: ConfigRidotta | null;
  senzaPrep: { coppie?: Record<string, string>; etichetta?: string };
}) {
  if (!prev) return <Riquadro><p className="text-sm text-tenue">Nessun preventivo per questo Matrimonio.</p></Riquadro>;
  const voceRid = ridotta ? listinoRighe.find((v) => v.categoria === "formula" && v.codice === ridotta.codice) : undefined;
  const formule = listinoRighe.filter((v) => v.categoria === "formula" && v !== voceRid);
  const formula = listinoRighe.find((v) => v.id === mat.formula_id) ?? listinoOggi.find((v) => v.id === mat.formula_id);
  // Servizio senza preparativi: formula collegata a quella scelta (blocco servizio-senza-preparativi)
  const codiceSenza = formula ? senzaPrep.coppie?.[formula.codice] : undefined;
  const voceSenza = codiceSenza ? listinoRighe.find((v) => v.categoria === "formula" && v.codice === codiceSenza) : undefined;
  const cfgSenza: ConfigRidotta | null = voceSenza ? { codice: voceSenza.codice, consente: [], tutte: true, opzione: "proponi_senza_preparativi", etichetta: senzaPrep.etichetta || "senza preparativi" } : null;
  const speciali = (prev.prezzi_speciali ?? {}) as Record<string, number>;
  const opzP = (prev.opzioni ?? {}) as Record<string, boolean>;
  // Voci proposte: le stesse che vedono gli Sposi (spunte, condizioni "solo se", video, prematrimoniale).
  const proposte = new Set<string>();
  try {
    if (formula) {
      for (const o of calcolaOfferta(listinoDaRighe(listinoRighe), preventivoDaRiga(prev as never, formula.codice, mat.pagina_congiunta)).voci) proposte.add(o.codice);
    }
  } catch { /* formula o prezzi non validi: nessun box degli opzionali */ }
  // Box dei prezzi: formula, presenza ridotta e voci proponibili, con i prezzi fissati del Matrimonio.
  const categorieBox = ["omaggio", "extra", "prewedding", "album", "replica", ...(opzP.proponi_video ? ["video-base", "video"] : [])];
  const boxPrezzi: { chiave: string; v: RigaListino }[] = [
    ...(formula ? [{ chiave: "servizio", v: listinoRighe.find((x) => x.codice === formula.codice) ?? formula }] : []),
    ...(voceRid && opzP.proponi_ridotta && !mat.pagina_congiunta ? [{ chiave: voceRid.codice, v: voceRid }] : []),
    ...(voceSenza && opzP.proponi_senza_preparativi && !mat.pagina_congiunta ? [{ chiave: voceSenza.codice, v: voceSenza }] : []),
    ...listinoRighe.filter((v) => categorieBox.includes(v.categoria) && proposte.has(v.codice))
      .map((v) => ({ chiave: v.codice, v })),
  ];
  const differenzeOggi = !!prev.listino_fissato && listinoOggi.some((o) => {
    const f = listinoRighe.find((x) => x.codice === o.codice);
    return o.attiva && (!f || f.prezzo !== o.prezzo || (f.prezzo_barrato ?? null) !== (o.prezzo_barrato ?? null));
  });
  const opz = (prev.opzioni ?? {}) as Record<string, boolean>;

  if (prev.confermato_il) {
    const righe = (Array.isArray(prev.righe_confermate) ? prev.righe_confermate : []) as { voce: string; importo: number }[];
    const scelte = ["servizio", ...prev.scelte.map((c) => c.split("*")[0]), ...boxPrezzi.filter((b) => b.v.categoria === "omaggio").map((b) => b.chiave)];
    const sceltaBox = (b: (typeof boxPrezzi)[number]) => scelte.includes(b.chiave) || scelte.includes(b.v.codice);
    const altre = boxPrezzi.filter((b) => !sceltaBox(b));
    // Confermato: servizi a sinistra, prezzi delle voci scelte a destra; il resto del listino chiuso sotto, a tutta larghezza
    return (
      <div className="grid lg:grid-cols-2 gap-4 items-start">
        <Riquadro titolo="Servizi confermati" azione={<span className="f-pill bg-ok-fondo text-ok">● Confermato il {data(prev.confermato_il)}</span>}>
          {righe.length > 0 && (
            <ul className="f-righe text-sm">{righe.map((r, i) => <li key={i}><span>{r.voce}</span><span className={`tabular-nums ${r.importo ? "" : "text-ok"}`}>{r.importo ? euro(r.importo) : "omaggio"}</span></li>)}</ul>
          )}
          <p className="text-xs text-tenue mt-4">Versione {prev.versione} · formula {formula?.codice ?? "—"} · non si modifica più.{prev.confermato_fuori ? ` Confermato fuori dall'app (${prev.confermato_fuori === "foglio" ? "vecchia pagina del foglio" : "altro"}): il contratto accettato è tracciato lì.` : ""}</p>
        </Riquadro>
        <Riquadro titolo="Prezzi delle voci scelte" azione={<span className="text-xs text-tenue">fissati alla conferma</span>}>
          <BoxPrezzi box={boxPrezzi.filter(sceltaBox)} speciali={speciali} scelte={scelte} />
        </Riquadro>
        {altre.length > 0 && (
          <details className="f-carta p-5 lg:col-span-2">
            <summary className="cursor-pointer text-sm font-medium">Altre voci del listino del Matrimonio <span className="text-tenue font-normal">· {altre.length}, non scelte</span></summary>
            <div className="mt-4"><BoxPrezzi box={altre} speciali={speciali} /></div>
          </details>
        )}
        <aside className="f-carta p-5 flex flex-col gap-3 text-sm">
          <span className="text-xs text-tenue">Totale fotografia</span>
          <span className="titolo text-[2.5rem] font-semibold leading-none tabular-nums">{prev.totale != null ? euroBreve(prev.totale) : "—"}</span>
          {prev.scelte.length > 0 && <p className="text-tenue">Scelte: {prev.scelte.join(", ")}</p>}
          {prev.note_cliente && <p className="bg-morbido rounded-[10px] p-3">“{prev.note_cliente}”</p>}
        </aside>
      </div>
    );
  }

  // Anteprima dei prezzi con il preventivo salvato
  const listino = listinoDaRighe(listinoRighe);
  let offerta: ReturnType<typeof calcolaOfferta> | null = null;
  let erroreOfferta = "";
  try {
    if (formula) offerta = calcolaOfferta(listino, preventivoDaRiga(prev as never, formula.codice, mat.pagina_congiunta));
  } catch (e) { erroreOfferta = e instanceof Error ? e.message : "Errore nel calcolo"; }
  let prezzoRidotta: number | null = null;
  try {
    if (formula && voceRid && opz.proponi_ridotta && !mat.pagina_congiunta) {
      prezzoRidotta = calcolaOfferta(listino, preventivoDaRiga(prev as never, formula.codice, false), { ridotta }).servizio.prezzo;
    }
  } catch { /* non disponibile */ }
  let prezzoSenza: number | null = null;
  try {
    if (formula && cfgSenza && opz.proponi_senza_preparativi && !mat.pagina_congiunta) {
      prezzoSenza = calcolaOfferta(listino, preventivoDaRiga(prev as never, formula.codice, false), { ridotta: cfgSenza }).servizio.prezzo;
    }
  } catch { /* non disponibile */ }
  const sceglibili = listinoRighe.filter((v) => v.attiva && (["extra", "prewedding", "album"] as Categoria[]).includes(v.categoria as Categoria));
  const barrato = offerta && formula && offerta.servizio.prezzo < formula.prezzo ? formula.prezzo : null;

  return (
    <div className="grid lg:grid-cols-[1fr_22rem] gap-4 items-start">
      <Modulo barra azione={salvaPreventivo} className="flex flex-col gap-4">
        <input type="hidden" name="id" value={prev.id} />
        <input type="hidden" name="matrimonio_id" value={mat.id} />
        <Riquadro titolo="Formula e proposte">
          <div className="grid gap-4">
            <Campo etichetta="Formula">
              <select name="formula_id" defaultValue={mat.formula_id ?? ""} className={inp}>
                <option value="">—</option>
                {formule.map((f) => <option key={f.id} value={f.id}>{f.codice} · {f.voce} · {euro(f.prezzo)}</option>)}
              </select>
            </Campo>
            <div className="flex flex-col gap-2.5">
              <Spunta nome="pagina_congiunta" etichetta="Pagina congiunta foto + video (con il videomaker)" attiva={mat.pagina_congiunta} />
              <Spunta nome="esempio" etichetta="Pagina di esempio (non è un Matrimonio vero)" attiva={mat.esempio} />
              <Spunta nome="proponi_video" etichetta="Proponi il video" attiva={opz.proponi_video} />
              <Spunta nome="proponi_prewedding" etichetta="Proponi il servizio prematrimoniale" attiva={opz.proponi_prewedding} />
              <Spunta nome="proponi_op2" etichetta="Proponi il secondo operatore fotografo" attiva={opz.proponi_op2} />
              <Spunta nome="proponi_op2_ibrido" etichetta="Proponi il secondo operatore ibrido (mai insieme al video)" attiva={opz.proponi_op2_ibrido} />
              {voceRid && !mat.pagina_congiunta && (
                <Spunta nome="proponi_ridotta" etichetta={`Proponi anche: ${voceRid.voce} (${euro(voceRid.prezzo)})`} attiva={opz.proponi_ridotta} />
              )}
              {voceSenza && !mat.pagina_congiunta && (
                <Spunta nome="proponi_senza_preparativi" etichetta={`Proponi anche senza preparativi: ${voceSenza.codice} (${euro(voceSenza.prezzo)})`} attiva={opz.proponi_senza_preparativi} />
              )}
            </div>
          </div>
        </Riquadro>
        <Riquadro titolo="Prezzi del Matrimonio" azione={<span className="text-xs text-tenue">{prev.listino_fissato ? "fissati: un cambio del listino non li tocca" : "si fissano al primo salvataggio con la formula"}</span>}>
          {boxPrezzi.length === 0 ? <p className="text-sm text-tenue">Scegli la formula e salva.</p>
            : <BoxPrezzi box={boxPrezzi} speciali={speciali} modificabile />}
          <p className="text-xs text-tenue mt-3">Prezzo scontato: vuoto = prezzo di listino, 0 = omaggio. Per tenerne conto, salva.</p>
        </Riquadro>
        <Riquadro titolo="Già selezionate all'apertura" azione={<span className="text-xs text-tenue">gli Sposi possono toglierle</span>}>
          <div className="grid sm:grid-cols-2 gap-x-6 gap-y-2.5">
            {sceglibili.map((v) => (
              <label key={v.codice} className="flex items-center gap-2.5 text-sm cursor-pointer">
                <input type="checkbox" name="preselezione" value={v.codice} defaultChecked={prev.preselezione.includes(v.codice)} className="size-4" />
                <span>{v.voce} <span className="text-tenue text-xs">{v.codice}</span></span>
              </label>
            ))}
          </div>
        </Riquadro>
      </Modulo>

      <aside className="f-carta p-5 flex flex-col gap-3 text-sm lg:sticky lg:top-6">
        <span className="text-xs text-tenue">Come la vedono gli Sposi · versione {prev.versione}</span>
        {erroreOfferta && <p className="text-errore">{erroreOfferta}</p>}
        {!formula && <p className="text-errore">Scegli una formula.</p>}
        {offerta && (
          <>
            <div className="flex items-baseline gap-2.5">
              <span className="titolo text-[2.5rem] font-semibold leading-none tabular-nums">{euroBreve(offerta.servizio.prezzo)}</span>
              {barrato && <s className="text-tenue tabular-nums">{euroBreve(barrato)}</s>}
            </div>
            {prezzoRidotta !== null && <p className="text-tenue">oppure {voceRid?.voce}: <b className="tabular-nums">{euroBreve(prezzoRidotta)}</b></p>}
            {prezzoSenza !== null && <p className="text-tenue">oppure senza preparativi: <b className="tabular-nums">{euroBreve(prezzoSenza)}</b></p>}
            {[["Inclusi", offerta.voci.filter((v) => v.categoria !== "formula" && (v.incluso || v.categoria === "omaggio"))],
              ["Opzionali, da aggiungere", offerta.voci.filter((v) => v.categoria !== "formula" && !v.incluso && v.categoria !== "omaggio")]]
              .filter(([, l]) => (l as typeof offerta.voci).length > 0).map(([titolo, l]) => (
              <div key={titolo as string}>
                <p className="text-xs text-tenue mb-1">{titolo as string}</p>
                <ul className="f-righe">
                  {(l as typeof offerta.voci).map((v) => (
                    <li key={v.codice}>
                      <span>{v.voce}{prev.preselezione.includes(v.codice) ? <span className="text-tenue"> · già scelto</span> : ""}</span>
                      <span className={`tabular-nums whitespace-nowrap ${v.incluso || v.categoria === "omaggio" ? "text-ok" : ""}`}>{v.incluso || v.categoria === "omaggio" ? "omaggio" : euroBreve(v.prezzo)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </>
        )}
        <p className="text-xs text-tenue">{prev.inviato_il ? `Inviato il ${data(prev.inviato_il)}` : "Non ancora inviato"} · si aggiorna dopo il salvataggio.</p>
        <div className="flex flex-col gap-2 pt-1">
          {urlSposi && <a href={urlSposi} target="_blank" rel="noopener noreferrer" className="f-btn justify-center">Apri come gli Sposi ↗</a>}
          <form action={segnaInviato}>
            <input type="hidden" name="id" value={prev.id} />
            <input type="hidden" name="matrimonio_id" value={mat.id} />
            <button className="f-btn w-full justify-center !bg-testo !text-fondo !border-transparent">{prev.inviato_il ? "Segna di nuovo come inviato oggi" : "Segna come inviato"}</button>
          </form>
          <details className="text-sm">
            <summary className="cursor-pointer text-tenue">Confermato fuori dall&apos;app?</summary>
            <Modulo azione={confermaFuoriApp} etichetta="Segna confermato" compatto className="flex flex-col gap-2 pt-2">
              <input type="hidden" name="id" value={prev.id} />
              <input type="hidden" name="matrimonio_id" value={mat.id} />
              <input type="date" name="confermato_il" required aria-label="Data della conferma" className="f-inp" />
              <select name="dove" aria-label="Dove" className="f-inp" defaultValue="foglio"><option value="foglio">Vecchia pagina del foglio</option><option value="altro">Altro (a voce, mail…)</option></select>
              <span className="text-xs text-tenue">Righe e totale dagli importi della scheda Pagamenti. Stato → Confermato.</span>
            </Modulo>
          </details>
          {differenzeOggi && (
            <form action={riallineaListino}>
              <input type="hidden" name="id" value={prev.id} />
              <input type="hidden" name="matrimonio_id" value={mat.id} />
              <button className="f-btn w-full justify-center" title="Il listino di oggi ha prezzi diversi da quelli fissati per questo Matrimonio">Riallinea al listino di oggi</button>
            </form>
          )}
        </div>
      </aside>
    </div>
  );
}

function AttivitaPagina({ eventi }: { eventi: { tipo: string; dettaglio: unknown; avvenuto_il: string }[] }) {
  const aperture = eventi.filter((e) => e.tipo === "apertura");
  const tocchi = eventi.filter((e) => e.tipo === "selezione" || e.tipo === "deselezione");
  const ora = (t: string) => {
    const p = Object.fromEntries(new Intl.DateTimeFormat("it-IT", { timeZone: "Europe/Rome", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" })
      .formatToParts(new Date(t)).map((x) => [x.type, x.value]));
    return `${p.day}.${p.month}.${p.year} ${p.hour}.${p.minute}`;
  };
  if (!eventi.length) return <Riquadro><p className="text-sm text-tenue">La pagina non è ancora stata aperta.</p></Riquadro>;
  const punto: Record<string, string> = { apertura: "bg-tenue", invio: "bg-ok", selezione: "bg-accento", deselezione: "bg-avviso" };
  return (
    <Riquadro titolo={`Aperta ${aperture.length} ${aperture.length === 1 ? "volta" : "volte"} · ${tocchi.length} opzioni toccate`} className="max-w-3xl">
      <ul className="f-righe text-sm">{eventi.map((e, i) => {
        const d = (e.dettaglio ?? {}) as Record<string, unknown>;
        const cosa = e.tipo === "apertura" ? "Apertura" : e.tipo === "invio" ? "Conferma" : `${e.tipo === "selezione" ? "Aggiunto" : "Tolto"} ${String(d.codice ?? "")}`;
        return <li key={i}><span className="flex items-center gap-2.5"><span className={`size-2 rounded-full ${punto[e.tipo] ?? "bg-tenue"}`} aria-hidden="true" />{cosa}</span><span className="tabular-nums text-tenue">{ora(e.avvenuto_il)}</span></li>;
      })}</ul>
    </Riquadro>
  );
}

async function SchedaTimeline({ mid, righe, sposi, formula, location }: {
  mid: string; formula: string | null; location: string;
  righe: { ora: string | null; fase: string | null; luogo: string | null; nota: string | null; nota_riservata: boolean; nota_privata: boolean }[];
  sposi: { ordine: number; nome: string | null; indirizzo_preparativi: string | null }[];
}) {
  const supabase = await supabaseSessione();
  const [luoghi, imp] = await Promise.all([
    supabase.from("location").select("nome, comune, provincia").order("nome"),
    supabase.from("impostazioni").select("scalette_timeline").maybeSingle(),
  ]);
  const nome = (o: number) => sposi.find((x) => x.ordine === o)?.nome?.trim().split(/\s+/)[0] ?? "";
  const casa = (o: number) => { const i = sposi.find((x) => x.ordine === o)?.indirizzo_preparativi; return (i && luogoCasa(i)) || "Casa privata"; };
  const ctx = { sposo1: nome(1), sposo2: nome(2), casa1: casa(1), casa2: casa(2), location, formula };
  const scalette = ((imp.data?.scalette_timeline ?? []) as Scaletta[]).filter((x) => x?.nome && Array.isArray(x.righe));
  const opzioniLuogo = [...new Set([
    ...(location ? [location] : []),
    ...[1, 2].map(casa).filter((c) => c !== "Casa privata"), "Casa privata",
    ...(luoghi.data ?? []).map((l) => `${l.nome}${l.comune ? ` - ${l.comune}${l.provincia ? ` ${l.provincia}` : ""}` : ""}`),
  ])];
  const momenti = [...new Set(scalette.flatMap((x) => compilaScaletta(x, ctx).map((r) => r.fase)).concat(
    ["Rito cristiano", "Rito civile", "Rito simbolico", "Pranzo", "Cena", "Scatti di gruppo", "Eventuali scatti"]))];
  return (
    <Riquadro titolo="Timeline">
      <Modulo barra azione={salvaTimeline}>
        <input type="hidden" name="matrimonio_id" value={mid} />
        <EditorTimeline iniziali={aEditor(righe)} predefinita={scalettaPerFormula(scalette, formula)}
          scalette={scalette.map((x) => ({ nome: x.nome, righe: compilaScaletta(x, ctx) }))} luoghi={opzioniLuogo} momenti={momenti} />
      </Modulo>
    </Riquadro>
  );
}

async function SchedaFornitori({ mid, location }: { mid: string; location: string | null }) {
  const supabase = await supabaseSessione();
  const [qui, anag, ruoli, sposi] = await Promise.all([
    supabase.from("matrimonio_fornitore").select("ruolo, ordine, fornitore(nome, instagram)").eq("matrimonio_id", mid).order("ordine"),
    aPagine<{ nome: string; instagram: string | null; categoria: string | null }>((da, a) => supabase.from("fornitore").select("nome, instagram, categoria").order("nome").order("id").range(da, a)),
    aPagine<{ ruolo: string | null }>((da, a) => supabase.from("matrimonio_fornitore").select("ruolo").order("matrimonio_id").order("fornitore_id").range(da, a)),
    supabase.from("sposo").select("ordine, nome, instagram").eq("matrimonio_id", mid).order("ordine"),
  ]);
  type Collegato = { ruolo: string | null; fornitore: { nome: string; instagram: string | null } | null };
  const righe = ((qui.data ?? []) as unknown as Collegato[]).filter((r) => r.fornitore)
    .map((r) => ({ ruolo: r.ruolo ?? "", nome: r.fornitore!.nome, instagram: r.fornitore!.instagram ? `@${r.fornitore!.instagram}` : "" }));
  // Matrimonio senza fornitori: si parte dalla location
  if (!righe.length && location) {
    const l = anag.data.find((a) => a.nome.trim().toLowerCase() === location.trim().toLowerCase());
    righe.push({ ruolo: "Location", nome: location, instagram: l?.instagram ? `@${l.instagram}` : "" });
  }
  const categorie = [...new Set([...ruoli.data.map((r) => r.ruolo), ...anag.data.map((a) => a.categoria)].filter((x): x is string => !!x))].sort();
  return (
    <Riquadro titolo="Fornitori" azione={<span className="text-xs text-tenue">per i crediti del portfolio</span>}>
      <Modulo barra azione={salvaFornitoriMatrimonio}>
        <input type="hidden" name="matrimonio_id" value={mid} />
        <div className="flex flex-col gap-2 mb-4 pb-4 border-b border-bordo">
          <div className="text-[0.8125rem] text-tenue font-medium">Sposi (nei crediti come Bride e Groom)</div>
          {(sposi.data ?? []).filter((x) => x.nome).map((x) => (
            <div key={x.ordine} className="grid grid-cols-2 sm:grid-cols-[10rem_1fr_12rem_5.5rem] gap-2 items-center">
              <span className="text-sm text-tenue">Sposa/o {x.ordine}</span>
              <span className="text-sm">{x.nome}</span>
              <input type="hidden" name="sposo_ordine" value={x.ordine} />
              <input name="sposo_instagram" defaultValue={x.instagram ? `@${x.instagram}` : ""} placeholder="@profilo" aria-label={`Instagram di ${x.nome}`} className="f-inp" autoComplete="off" />
            </div>
          ))}
          {!(sposi.data ?? []).some((x) => x.nome) && <p className="text-sm text-tenue">Nomi degli Sposi da inserire in &quot;Sposi e dati&quot;.</p>}
        </div>
        <EditorFornitori iniziali={righe} anagrafica={anag.data} categorie={categorie} />
      </Modulo>
    </Riquadro>
  );
}

const NOME_VOCE: Record<string, string> = {
  servizio: "Servizio fotografico", prewedding: "Prematrimoniale", photo_booth: "Photo booth", secondo_operatore: "Secondo operatore",
  memory_box: "Memory box", album: "Album", album_genitori: "Album genitori", extra: "Extra",
};

const NOME_RATA: Record<string, string> = { acconto: "Acconto", saldo: "Saldo", album: "Album", album_genitori: "Album genitori", altro: "Incasso dal foglio / altro" };

function SchedaPagamenti({ mid, dataMatrimonio, importi, incassi }: {
  mid: string; dataMatrimonio: string | null; importi: { voce: string; importo: number }[];
  incassi: { id: string; tipo: string; importo: number; scadenza: string | null; pagato_il: string | null; note: string | null }[];
}) {
  const perVoce = Object.fromEntries(importi.map((x) => [x.voce, x.importo]));
  const rate = calcolaRate(perVoce, incassi, dataMatrimonio);
  const oggi = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" });
  const voci = (
    <Riquadro titolo="Voci e importi" azione={<span className="text-xs text-tenue">le rate si ricalcolano da qui</span>}>
      {importi.length > 0 && (
        <ul className="f-righe text-sm mb-4">{importi.map((x) => (
          <li key={x.voce} className="items-center">
            <span>{NOME_VOCE[x.voce] ?? x.voce}</span>
            <Modulo azione={salvaImporto} etichetta="Salva" compatto className="flex items-center gap-2">
              <input type="hidden" name="matrimonio_id" value={mid} />
              <input type="hidden" name="voce" value={x.voce} />
              <input name="importo" defaultValue={(x.importo / 100).toFixed(2).replace(".", ",")} aria-label={`Importo ${NOME_VOCE[x.voce] ?? x.voce}`} className={`${inp} !w-28 !py-1.5 text-sm text-right`} />
            </Modulo>
          </li>
        ))}</ul>
      )}
      <Modulo azione={salvaImporto} etichetta="Aggiungi" compatto className="flex flex-wrap items-center gap-2">
        <input type="hidden" name="matrimonio_id" value={mid} />
        <select name="voce" aria-label="Voce" className={`${inp} !w-auto !py-1.5 text-sm`} defaultValue="album">
          {Object.entries(NOME_VOCE).filter(([k]) => !importi.some((x) => x.voce === k)).map(([k, t]) => <option key={k} value={k}>{t}</option>)}
        </select>
        <input name="importo" placeholder="500" inputMode="decimal" aria-label="Importo" className={`${inp} !w-28 !py-1.5 text-sm text-right`} />
      </Modulo>
    </Riquadro>
  );
  if (!importi.length) return <div className="flex flex-col gap-4"><Riquadro><p className="text-sm text-tenue">Nessun importo: le rate compaiono dopo la conferma del preventivo, oppure aggiungi le voci qui sotto.</p></Riquadro>{voci}</div>;
  const registrati = incassi.filter((x) => x.pagato_il);
  return (
    <div className="flex flex-col gap-4">
      <div className="f-carta overflow-x-auto">
        <table className="f-tabella">
          <thead><tr><th>Rata</th><th>Scadenza</th><th className="num">Dovuto</th><th className="num">Incassato</th><th className="num">Manca</th><th></th></tr></thead>
          <tbody>{rate.map((r) => {
            const manca = Math.max(0, r.dovuto - r.incassato);
            const scaduta = manca > 0 && r.scadenza && r.scadenza < oggi;
            return (
              <tr key={r.tipo}>
                <td className="font-medium whitespace-nowrap">{NOME_RATA[r.tipo]}</td>
                <td className={`tabular-nums whitespace-nowrap ${scaduta ? "text-avviso font-medium" : ""}`}>{r.scadenza ? data(r.scadenza) : r.tipo === "saldo" ? "alla consegna" : r.tipo === "album" ? "alla consegna album" : "—"}</td>
                <td className="num">{euro(r.dovuto)}</td>
                <td className="num">{euro(r.incassato)}</td>
                <td className="num">{manca ? euro(manca) : <span className="f-pill bg-ok-fondo text-ok">✓ pagato</span>}</td>
                <td>
                  {manca > 0 && (
                    <Modulo azione={registraIncasso} etichetta="Segna pagato" compatto className="flex items-center gap-2 justify-end">
                      <input type="hidden" name="matrimonio_id" value={mid} />
                      <input type="hidden" name="tipo" value={r.tipo} />
                      <input name="importo" defaultValue={(manca / 100).toFixed(2).replace(".", ",")} className={`${inp} !w-24 !py-1.5 text-sm text-right`} aria-label="Importo" />
                      <input type="date" name="pagato_il" defaultValue={oggi} className={`${inp} !w-auto !py-1.5 text-sm`} aria-label="Data" />
                    </Modulo>
                  )}
                </td>
              </tr>
            );
          })}</tbody>
        </table>
      </div>
      <p className="text-xs text-tenue">Se l&apos;acconto incassato è diverso dal calcolo, l&apos;acconto diventa quello e il saldo si ricalcola. Correggi l&apos;importo prima di premere &quot;Segna pagato&quot;.</p>

      <div className="grid lg:grid-cols-2 gap-4 items-start">
        <Riquadro titolo="Incassi registrati">
          {registrati.length ? (
            <ul className="f-righe text-sm">{registrati.map((x) => (
              <li key={x.id}>
                <span>{NOME_RATA[x.tipo] ?? x.tipo} <span className="text-tenue">· {data(x.pagato_il)}{x.note ? ` · ${x.note}` : ""}</span></span>
                <span className="flex items-center gap-3 tabular-nums">{euro(x.importo)}
                  <form action={eliminaIncasso}><input type="hidden" name="id" value={x.id} /><input type="hidden" name="matrimonio_id" value={mid} />
                    <button className="text-tenue hover:text-errore text-xs" aria-label="Elimina incasso" title="Elimina">✕</button></form>
                </span>
              </li>
            ))}</ul>
          ) : <p className="text-sm text-tenue">Nessun incasso registrato.</p>}
        </Riquadro>
        <Riquadro titolo="Aggiungi incasso">
          <Modulo azione={registraIncasso} etichetta="Registra">
            <input type="hidden" name="matrimonio_id" value={mid} />
            <div className="grid grid-cols-2 gap-4">
              <Campo etichetta="Rata"><select name="tipo" className={inp} defaultValue="acconto">{["acconto", "saldo", "album", "altro"].map((t) => <option key={t} value={t}>{NOME_RATA[t]}</option>)}</select></Campo>
              <Campo etichetta="Importo (€)"><input name="importo" className={inp} placeholder="800" inputMode="decimal" /></Campo>
              <Campo etichetta="Data"><input type="date" name="pagato_il" defaultValue={oggi} className={inp} /></Campo>
              <Campo etichetta="Nota"><input name="note" className={inp} /></Campo>
            </div>
          </Modulo>
        </Riquadro>
      </div>
      {voci}
    </div>
  );
}

async function SchedaMessaggi({ mat, sposi, prev, listinoRighe, videomaker, urlSposi, importoAlbum }: {
  importoAlbum: number;
  mat: { id: string; data_inizio: string | null; formula_id: string | null; pagina_congiunta: boolean; videomaker_id: string | null; link_upyourshoot: string | null; stato: string; foto_consegnate_il: string | null; recensione_ricevuta: boolean; recensione_saltata: boolean; recensione_chiesta_il: string | null };
  sposi: { ordine: number; nome: string | null; email: string | null; telefono: string | null }[];
  prev: { versione: number; opzioni: unknown; inviato_il: string | null; confermato_il: string | null } | null;
  listinoRighe: RigaListino[]; videomaker: { id: string; nome: string; codice: string | null; telefono: string | null }[]; urlSposi: string | null;
}) {
  if (!urlSposi) return <Riquadro><p className="text-sm text-tenue">Questo Matrimonio non ha un link Sposi: crealo prima di mandare messaggi.</p></Riquadro>;
  const supabase = await supabaseSessione();
  const [imp, modelli, invii, contatti] = await Promise.all([
    supabase.from("impostazioni").select("marchio, colori, firma, url_recensioni").single(),
    supabase.from("modello_messaggio").select("chiave, oggetto, corpo_mail, corpo_whatsapp"),
    supabase.from("invio").select("modello, canale, stato, inviato_il, created_at, errore").eq("matrimonio_id", mat.id).order("created_at", { ascending: false }).limit(30),
    supabase.from("contatto").select("id, tipo, canale, avvenuto_il, nota, prossimo_il, esito, appuntamento_il").eq("matrimonio_id", mat.id),
  ]);
  const marchio = (imp.data?.marchio ?? {}) as Record<string, string | undefined>;
  const firma = { testo: imp.data?.firma || marchio.firma || marchio.titolare || "", html: marchio.firma_mail_html || undefined };

  // Omaggi e video del preventivo attuale
  const formula = listinoRighe.find((v) => v.id === mat.formula_id);
  let omaggi: string[] = [];
  let codiciVideo: string[] = [];
  if (prev && formula) {
    try {
      const o = calcolaOfferta(listinoDaRighe(listinoRighe), preventivoDaRiga(prev as never, formula.codice, mat.pagina_congiunta));
      omaggi = o.voci.filter((v) => v.categoria !== "formula" && (v.incluso || v.categoria === "omaggio")).map((v) => v.voce);
      codiciVideo = o.voci.map((v) => listinoRighe.find((r) => r.codice === v.codice)?.collaboratore).filter((c): c is string => !!c);
    } catch { /* senza offerta valida: niente omaggi nel testo */ }
  }
  const opz = (prev?.opzioni ?? {}) as Record<string, boolean>;
  const vm = videomaker.find((v) => v.id === mat.videomaker_id) ?? videomaker.find((v) => v.codice && codiciVideo.includes(v.codice)) ?? videomaker[0];
  const valori = {
    NOMI: nomiBrevi(sposi), DATA: data(mat.data_inizio), DATA_ESTESA: dataEstesa(mat.data_inizio),
    DATA_LUNGA: dataEstesa(mat.data_inizio).replace(/^\S+ /, ""),
    LINK: urlSposi, LINK_TIMELINE: `${urlSposi}#azp-timeline`, VERSIONE: prev ? `v${String(prev.versione).padStart(2, "0")}` : "",
    URL_RECENSIONI: imp.data?.url_recensioni ?? "", VIDEOMAKER: vm?.nome ?? "", VIDEOMAKER_TELEFONO: vm?.telefono ?? "",
    LINK_ALBUM: `${urlSposi}#azp-anteprima`, LINK_PROPOSTA: `${urlSposi}#azp-album`,
  };
  const pronti = preparaMessaggi(modelli.data ?? [], valori, { omaggi, video: !!opz.proponi_video && !mat.pagina_congiunta, firma: firma.testo, titoli: { duo: marchio.nome_proposta_congiunta }, galleria: mat.link_upyourshoot ?? "" });
  const persone = [...sposi].sort((a, b) => a.ordine - b.ordine).map((x) => ({ nome: x.nome ?? "", email: x.email?.trim() ?? "", telefono: x.telefono ?? "" }));
  const titolo = Object.fromEntries([...MESSAGGI.map((m) => [m.chiave, m.chiave === "duo" && marchio.nome_proposta_congiunta ? marchio.nome_proposta_congiunta : m.titolo]), ["conferma_sposi", "Conferma"]]);
  type Voce = { il: string; cosa: string; come: string; nota?: string | null; prossimo?: string | null; id?: string; errore?: string | true | null; tipo?: string; canale?: string; esito?: string | null; appuntamento?: string | null };
  const storia: Voce[] = [
    ...(invii.data ?? []).map((x) => ({
      il: x.inviato_il ?? x.created_at, cosa: titolo[x.modello ?? ""] ?? x.modello ?? "", come: x.canale === "mail" ? "mail dall'app" : "WhatsApp dall'app",
      errore: x.stato === "errore" ? (x.errore || true) : null,
    })),
    ...(contatti.data ?? []).map((x) => ({
      il: x.avvenuto_il, cosa: x.tipo === "invio" ? "Invio del preventivo" : "Contatto", come: CANALE_CONTATTO[x.canale] ?? x.canale,
      nota: x.nota, prossimo: x.prossimo_il, id: x.id, tipo: x.tipo, canale: x.canale, esito: x.esito, appuntamento: x.appuntamento_il,
    })),
  ].sort((a, b) => b.il.localeCompare(a.il));
  return (
    <div className="flex flex-col gap-4">
    <Messaggi mid={mat.id} pronti={pronti} persone={persone} firma={firma} stile={stileDaColori(imp.data?.colori as Record<string, string> | null)}
      suggerito={messaggioSuggerito({ confermato: !!prev?.confermato_il, inviato: !!prev?.inviato_il, congiunta: mat.pagina_congiunta, stato: mat.stato, propostaAlbum: STATI_PROPOSTA.includes(mat.stato) && !importoAlbum,
        recensione: STATI_RECENSIONE.includes(mat.stato) && !!mat.foto_consegnate_il && !mat.recensione_ricevuta && !mat.recensione_saltata && !mat.recensione_chiesta_il })} />
      <div className="grid lg:grid-cols-2 gap-4 items-start">
        <Riquadro titolo="Segna un contatto" azione={<span className="text-xs text-tenue">telefonate, WhatsApp, incontri, invii fuori dall&apos;app</span>}>
          <Modulo azione={registraContatto} etichetta="Segna">
            <input type="hidden" name="matrimonio_id" value={mat.id} />
            <div className="grid sm:grid-cols-2 gap-4">
              <Campo etichetta="Cosa">
                <select name="tipo" className={inp} defaultValue="follow_up">
                  <option value="follow_up">Contatto o follow up</option><option value="invio">Invio del preventivo</option>
                </select>
              </Campo>
              <Campo etichetta="Come">
                <select name="canale" className={inp} defaultValue="whatsapp">
                  {Object.entries(CANALE_CONTATTO).map(([k, t]) => <option key={k} value={k}>{t}</option>)}
                </select>
              </Campo>
              <Campo etichetta="Data e ora"><input type="datetime-local" name="avvenuto_il" required defaultValue={localeRoma(new Date().toISOString())} className={inp} /></Campo>
              <Campo etichetta="Prossimo follow-up (facoltativo)"><input type="date" name="prossimo_il" className={inp} /></Campo>
              <Campo etichetta="Appuntamento fissato (crea [FCO] in calendario)"><input type="datetime-local" name="appuntamento_il" className={inp} /></Campo>
              <Campo etichetta="Esito">
                <select name="esito" className={inp} defaultValue="">
                  <option value="">—</option>
                  {Object.entries(ESITO_CONTATTO).map(([k, t]) => <option key={k} value={k}>{t}</option>)}
                </select>
              </Campo>
              <Campo etichetta="Nota" largo><input name="nota" maxLength={500} placeholder="es. ci pensano, risentire a gennaio" className={inp} /></Campo>
            </div>
          </Modulo>
        </Riquadro>
        <Riquadro titolo="Storia dei contatti" className="relative">
          {storia.length ? (
            <ul className="f-righe text-sm">{storia.map((x, i) => (
              <li key={i}>
                <span className="min-w-0">{x.cosa} <span className="text-tenue">· {x.come}</span>
                  {x.errore && <span className="text-errore"> · non inviata{x.errore !== true ? ` (${x.errore})` : ""}</span>}
                  {x.esito && <span className={`ml-2 f-pill ${x.esito === "negativo" ? "bg-avviso-fondo text-avviso" : x.esito === "positivo" ? "bg-ok-fondo text-ok" : "bg-morbido text-tenue"}`}>{ESITO_CONTATTO[x.esito]?.split(" (")[0]}</span>}
                  {x.nota && <span className="block text-xs text-tenue">{x.nota}</span>}
                  {x.appuntamento ? <span className="block text-xs text-avviso">appuntamento {dataOra(x.appuntamento)} · [FCO] in calendario</span>
                    : x.prossimo && <span className="block text-xs text-avviso">prossimo follow-up dal {data(x.prossimo)}</span>}</span>
                <span className="flex items-start gap-3 tabular-nums text-tenue whitespace-nowrap">{dataOra(x.il)}
                  {x.id && (
                    <details className="group">
                      <summary className="list-none cursor-pointer hover:text-testo text-xs" aria-label="Modifica contatto" title="Modifica">✎</summary>
                      <div className="absolute right-5 z-20 mt-2 w-[min(28rem,85vw)] f-carta p-4 shadow-lg whitespace-normal text-left text-testo">
                        <Modulo azione={aggiornaContatto} etichetta="Salva">
                          <input type="hidden" name="id" value={x.id} />
                          <input type="hidden" name="matrimonio_id" value={mat.id} />
                          <div className="grid sm:grid-cols-2 gap-3">
                            <Campo etichetta="Cosa"><select name="tipo" defaultValue={x.tipo} className={inp}><option value="follow_up">Contatto o follow up</option><option value="invio">Invio del preventivo</option></select></Campo>
                            <Campo etichetta="Come"><select name="canale" defaultValue={x.canale} className={inp}>{Object.entries(CANALE_CONTATTO).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></Campo>
                            <Campo etichetta="Data e ora"><input type="datetime-local" name="avvenuto_il" required defaultValue={localeRoma(x.il)} className={inp} /></Campo>
                            <Campo etichetta="Prossimo follow-up"><input type="date" name="prossimo_il" defaultValue={x.prossimo ?? ""} className={inp} /></Campo>
                            <Campo etichetta="Appuntamento ([FCO])"><input type="datetime-local" name="appuntamento_il" defaultValue={x.appuntamento ? localeRoma(x.appuntamento) : ""} className={inp} /></Campo>
                            <Campo etichetta="Esito"><select name="esito" defaultValue={x.esito ?? ""} className={inp}><option value="">—</option>{Object.entries(ESITO_CONTATTO).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></Campo>
                            <Campo etichetta="Nota" largo><input name="nota" maxLength={500} defaultValue={x.nota ?? ""} className={inp} /></Campo>
                          </div>
                        </Modulo>
                      </div>
                    </details>
                  )}
                  {x.id && <form action={eliminaContatto}><input type="hidden" name="id" value={x.id} /><input type="hidden" name="matrimonio_id" value={mat.id} />
                    <button className="hover:text-errore text-xs" aria-label="Elimina contatto" title="Elimina">✕</button></form>}
                </span>
              </li>
            ))}</ul>
          ) : <p className="text-sm text-tenue">Nessun contatto ancora.</p>}
        </Riquadro>
      </div>
    </div>
  );
}

const ESITO_CONTATTO: Record<string, string> = { nessuna_risposta: "Nessuna risposta", positivo: "Interessati", negativo: "Riscontro negativo (chiude come Perso)" };

const CANALE_CONTATTO: Record<string, string> = { whatsapp: "WhatsApp", telefono: "Telefono", mail: "Mail", persona: "Di persona", altro: "Altro" };

const FASE_ALBUM: Record<string, string> = {
  istruzioni: "In attesa della selezione degli Sposi",
  selezione: "Selezione ricevuta: da impaginare",
  anteprima: "Anteprima inviata: in attesa di risposta",
  modifiche: "Modifiche richieste: da caricare la nuova versione",
  approvato: "Approvato: da mandare in stampa",
};

async function SchedaAlbum({ mid, stato, scelte, importi }: { mid: string; stato: string; scelte: string[]; importi: { voce: string; importo: number }[] }) {
  // La scheda è già passata dalla policy admin (il Matrimonio è stato letto con la sessione).
  const supabase = await supabaseSessione();
  const [alb, blk] = await Promise.all([
    supabase.from("album").select("tipo, selezione_il, copertina, copertina_nota, note_sposi, anteprima_path, anteprima_nome, anteprima_il, approvato_il, modifiche_il, note_modifiche, scelto_il, scelta").eq("matrimonio_id", mid).maybeSingle(),
    supabase.from("blocco_pagina").select("dati").eq("chiave", "album-sposi").maybeSingle(),
  ]);
  const a = alb.data as RigaAlbum | null;
  const blocco = (blk.data?.dati ?? null) as BloccoAlbum | null;
  const imp = Object.fromEntries(importi.map((x) => [x.voce, x.importo]));
  const tipo = tipoAlbum({ tipo: a?.tipo, scelte, importoAlbum: imp.album ?? 0, blocco });
  const fase = faseAlbum(stato, a);
  let url = "";
  if (a?.anteprima_path?.startsWith(`${mid}/`)) {
    const { data: f } = await supabaseServizio().storage.from(BUCKET_ALBUM).createSignedUrl(a.anteprima_path, 60 * 30);
    url = f?.signedUrl ?? "";
  }
  const copertine = [...(blocco?.copertine?.standard ?? []), ...(blocco?.copertine?.premium ?? [])];
  const inPercorso = stato === "wdg_album_todo" || stato === "wdg_album";
  return (
    <div className="flex flex-col gap-4">
      {!blocco && <Riquadro><p className="text-sm text-errore">Mancano i testi dell&apos;album: premi &quot;Aggiorna i testi&quot; in Importa.</p></Riquadro>}
      <div className="grid lg:grid-cols-2 gap-4 items-start">
        <Riquadro titolo="A che punto siamo">
          <ul className="f-righe text-sm">
            <li><span className="text-tenue">Fase</span><span className="text-right">{fase ? FASE_ALBUM[fase] : inPercorso ? "—" : "La sezione album compare nella pagina in \"Album da fare\" e \"Album\""}</span></li>
            <li><span className="text-tenue">Album</span><span className="text-right">{tipo === "standard" ? "Standard" : "Premium"}{imp.album ? ` · ${euro(imp.album)}` : " · nessun importo"}{imp.album_genitori ? ` + genitori ${euro(imp.album_genitori)}` : ""}</span></li>
            {a?.scelto_il && <li><span className="text-tenue">Scelto dalla pagina</span><span className="text-right">il {data(a.scelto_il)}{a.scelta?.length ? ` · ${a.scelta.map((x) => x.voce).join(", ")}` : ""}</span></li>}
            <li><span className="text-tenue">Selezione</span><span className="text-right">{a?.selezione_il ? `ricevuta il ${data(a.selezione_il)}` : "non ancora"}</span></li>
            <li><span className="text-tenue">Copertina</span><span className="text-right">{a ? testoCopertina(blocco, a) || "—" : "—"}</span></li>
            {a?.note_sposi && <li><span className="text-tenue">Note degli Sposi</span><span className="whitespace-pre-line text-right">{a.note_sposi}</span></li>}
            {a?.approvato_il && <li><span className="text-tenue">Approvato</span><span className="text-right">il {data(a.approvato_il)}</span></li>}
          </ul>
        </Riquadro>
        <Riquadro titolo="Anteprima dell'impaginazione">
          {a?.anteprima_path ? (
            <p className="text-sm mb-4">
              {url ? <a href={url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">{a.anteprima_nome || "Apri l'anteprima"} ↗</a> : "Anteprima non leggibile ora"}
              <span className="text-tenue"> · caricata il {data(a.anteprima_il)}</span>
            </p>
          ) : <p className="text-sm text-tenue mb-4">Nessuna anteprima caricata.</p>}
          <CaricaAnteprima mid={mid} nuova={!!a?.anteprima_path} />
        </Riquadro>
      </div>
      {a?.note_modifiche && (
        <Riquadro titolo="Modifiche e note degli Sposi">
          <p className="text-sm whitespace-pre-line">{a.note_modifiche}</p>
        </Riquadro>
      )}
      <Riquadro titolo="Dati dell'album" azione={<span className="text-xs text-tenue">per correggere o inserire al posto degli Sposi</span>}>
        <Modulo azione={salvaAlbum} etichetta="Salva">
          <input type="hidden" name="matrimonio_id" value={mid} />
          <div className="grid sm:grid-cols-3 gap-4">
            <Campo etichetta="Tipo">
              <select name="tipo" defaultValue={a?.tipo ?? ""} className={inp}>
                <option value="">Dal preventivo ({tipoAlbum({ tipo: null, scelte, importoAlbum: imp.album ?? 0, blocco }) === "standard" ? "Standard" : "Premium"})</option>
                <option value="standard">Standard</option><option value="premium">Premium</option>
              </select>
            </Campo>
            <Campo etichetta="Copertina">
              <select name="copertina" defaultValue={a?.copertina ?? ""} className={inp}>
                <option value="">—</option>{copertine.map((c) => <option key={c.valore} value={c.valore}>{c.etichetta}</option>)}
              </select>
            </Campo>
            <Campo etichetta="Indicazione (foto, colore…)"><input name="copertina_nota" defaultValue={a?.copertina_nota ?? ""} className={inp} /></Campo>
          </div>
        </Modulo>
      </Riquadro>
    </div>
  );
}

function dataOra(t: string) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("it-IT", { timeZone: "Europe/Rome", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" })
    .formatToParts(new Date(t)).map((x) => [x.type, x.value]));
  return `${p.day}.${p.month}.${p.year} ${p.hour}.${p.minute}`;
}

const GRUPPI_BOX: [string, string[]][] = [
  ["Servizio", ["formula"]],
  ["Omaggi", ["omaggio"]],
  ["Opzionali", ["extra", "prewedding"]],
  ["Album", ["album", "replica"]],
  ["Video", ["video-base", "video"]],
];

function BoxPrezzi({ box, speciali, modificabile, scelte }: {
  box: { chiave: string; v: { codice: string; voce: string; prezzo: number; prezzo_barrato: number | null; categoria: string; gruppo?: string | null } }[];
  speciali: Record<string, number>; modificabile?: boolean; scelte?: string[];
}) {
  return (
    <div className="flex flex-col gap-5">
      {GRUPPI_BOX.map(([titolo, categorie]) => {
        const del = box.filter((b) => categorie.includes(b.v.categoria));
        if (!del.length) return null;
        return (
          <div key={titolo} className="flex flex-col gap-2">
            <p className="text-xs font-medium uppercase tracking-wide text-tenue">{titolo}</p>
            {/* Colonne in base allo spazio del riquadro, non dello schermo: card mai più strette di 11rem */}
            <div className="grid grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-3">
              {del.map(({ chiave, v }) => {
                const sc = speciali[chiave.toLowerCase()];
                const scelta = scelte?.includes(chiave) || scelte?.includes(v.codice);
                return (
                  <div key={chiave} className={`min-w-0 rounded-[12px] border p-3 flex flex-col gap-1.5 text-sm ${scelta ? "border-ok bg-ok-fondo" : "border-bordo"}`}>
                    <div className="min-w-0">
                      <span className="block font-medium leading-tight">{v.voce}</span>
                      <span className="block text-xs text-tenue truncate" title={v.codice}>{v.codice}{v.gruppo ? ` · ${v.gruppo}` : ""}</span>
                    </div>
                    <dl className="text-xs text-tenue tabular-nums flex flex-col gap-0.5">
                      <div className="flex justify-between gap-2"><dt>Listino</dt><dd className="whitespace-nowrap font-semibold text-testo">{euro(v.prezzo)}</dd></div>
                      <div className="flex justify-between gap-2"><dt>Barrato</dt><dd className="whitespace-nowrap">{v.prezzo_barrato ? <s>{euro(v.prezzo_barrato)}</s> : "—"}</dd></div>
                    </dl>
                    {modificabile ? (
                      <label className="flex items-center gap-2 text-xs">Scontato
                        <input name={`sconto__${chiave}`} inputMode="decimal" defaultValue={sc !== undefined ? String(sc / 100).replace(".", ",") : ""}
                          placeholder="—" className={`${inp} !py-1 !px-2 w-24 tabular-nums`} /> €
                      </label>
                    ) : sc !== undefined ? <span className="text-xs flex justify-between gap-2">Scontato <b className="tabular-nums whitespace-nowrap">{euro(sc)}</b></span> : null}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
