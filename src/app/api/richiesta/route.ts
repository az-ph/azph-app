import { NextResponse, type NextRequest } from "next/server";
import { supabaseServizio } from "@/lib/supabase/server";
import { CampiRichiesta, erroriRichiesta, fonteDa, locationDa, nomeCompleto, notaRichiesta } from "@/lib/richiesta";
import { nuovoToken } from "@/lib/token";
import { controllaData } from "@/lib/admin/data-libera";
import { entroPoco, sincronizzaMatrimonio } from "@/lib/admin/sincronizza-calendario";
import { notificaTitolare } from "@/lib/mail/notifica";
import { inviaMail } from "@/lib/mail/resend";
import { componi, riempi, stileDaColori } from "@/lib/mail/testo";
import { ETICHETTA_STATO } from "@/lib/admin/stati";

/**
 * Richiesta di preventivo dal form del sito (pagina /richiesta): crea il Matrimonio "Da contattare",
 * avvisa il titolare (con i controlli sulla data) e manda alla coppia la ricevuta, se c'è il modello.
 * Niente IP né cookie; nei log nessun dato personale.
 */
export const dynamic = "force-dynamic";

const oggiRoma = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" });
const piuGiorni = (d: string, n: number) => new Date(Date.parse(d + "T12:00:00Z") + n * 86400000).toISOString().slice(0, 10);
const gg = (iso: string) => iso.split("-").reverse().join("/");

/** Solo il sito del titolare (impostazioni → marchio.sito, con e senza www) può leggere la risposta. */
async function origineAmmessa(req: NextRequest): Promise<string | null> {
  const o = req.headers.get("origin");
  if (!o) return null;
  const { data } = await supabaseServizio().from("impostazioni").select("marchio").single();
  const sito = String((data?.marchio as Record<string, string> | null)?.sito ?? "");
  try {
    const host = (u: string) => new URL(u).hostname.replace(/^www\./, "");
    return sito && host(o) === host(sito.startsWith("http") ? sito : `https://${sito}`) ? o : null;
  } catch { return null; }
}

function risposta(corpo: object, origine: string | null, stato = 200) {
  const r = NextResponse.json(corpo, { status: stato });
  if (origine) { r.headers.set("Access-Control-Allow-Origin", origine); r.headers.set("Vary", "Origin"); }
  return r;
}

export async function OPTIONS(req: NextRequest) {
  const origine = await origineAmmessa(req);
  const r = new NextResponse(null, { status: 204 });
  if (origine) {
    r.headers.set("Access-Control-Allow-Origin", origine);
    r.headers.set("Access-Control-Allow-Methods", "POST, OPTIONS");
    r.headers.set("Access-Control-Allow-Headers", "Content-Type");
  }
  return r;
}

export async function POST(req: NextRequest) {
  const origine = await origineAmmessa(req);
  let grezzi: Record<string, string> = {};
  try {
    const fd = await req.formData();
    fd.forEach((v, k) => { if (typeof v === "string") grezzi[k] = v; });
  } catch { grezzi = {}; }
  const p = CampiRichiesta.safeParse(grezzi);
  if (!p.success) return risposta({ ok: false, errore: "Dati non validi." }, origine, 400);
  const r = p.data;
  if (r.sito) return risposta({ ok: true }, origine); // campo trappola compilato: un programma, non una persona
  if (r.k) return risposta({ ok: false, errore: "Per inserire una richiesta usa Nuovo Matrimonio nell'app." }, origine, 400);
  const errore = erroriRichiesta(r);
  if (errore) return risposta({ ok: false, errore }, origine, 400);

  const db = supabaseServizio();
  const oggi = oggiRoma();

  // Doppio invio (stessa email negli ultimi 15 minuti): stessa pratica, niente doppioni.
  const recente = await db.from("sposo").select("matrimonio:matrimonio_id ( codice_id, created_at )")
    .ilike("email", r.email1.replace(/[%_\\]/g, "\\$&")).limit(5);
  const gia = (recente.data ?? []).map((x) => x.matrimonio as unknown as { codice_id: string; created_at: string } | null)
    .find((m) => m && Date.now() - Date.parse(m.created_at) < 15 * 60_000);
  if (gia) return risposta({ ok: true, id: gia.codice_id }, origine);

  const [imp, loc] = await Promise.all([
    db.from("impostazioni").select("fonti, marchio, colori, firma").single(),
    db.from("location").select("id, nome").eq("tipo", "location"),
  ]);
  const fonti = (imp.data?.fonti ?? []) as { codice: string; nome: string }[];
  const sposi = [
    { ordine: 1, nome: nomeCompleto(r.nome1, r.cognome1), telefono: r.telefono1, email: r.email1 },
    { ordine: 2, nome: nomeCompleto(r.nome2, r.cognome2), telefono: r.telefono2, email: r.email2 },
  ];
  const { data: creato, error } = await db.rpc("richiesta_dal_sito", {
    dati: {
      fonte: fonteDa(r.conosciuto, fonti) ?? "", data_inizio: r.data, location_id: locationDa(r.ricevimento, loc.data ?? []) ?? "",
      note_private: notaRichiesta(r, oggi), token: nuovoToken(), sposi,
    },
  });
  const nuovo = (creato as { id: string; codice: string }[] | null)?.[0];
  if (error || !nuovo) {
    console.error("Richiesta dal sito non salvata.");
    return risposta({ ok: false, errore: "Non salvata." }, origine, 500);
  }

  const base = process.env.URL || `https://${req.headers.get("host") ?? ""}`;
  const nomi = `${r.nome1} e ${r.nome2}`;

  // Controlli sulla data (Matrimoni e calendario) per l'avviso al titolare
  const avvisi: string[] = [];
  if (r.data) {
    const [c, prima, dopo] = await Promise.all([r.data, piuGiorni(r.data, -1), piuGiorni(r.data, 1)].map((d, i) => controllaData(d, i === 0 ? nuovo.id : undefined, db)));
    for (const m of c.matrimoni) avvisi.push(`⚠️ ${m.stato.startsWith("wdg") ? "Data occupata" : "Altro preventivo"} il ${gg(r.data)}: ${m.nomi || m.codice} (${m.codice}, ${ETICHETTA_STATO[m.stato] ?? m.stato})`);
    for (const x of c.impegni) avvisi.push(`In calendario il ${gg(r.data)}: ${x.titolo}`);
    for (const [d, giorno] of [[prima, "Il giorno prima"], [dopo, "Il giorno dopo"]] as const)
      for (const m of d.matrimoni) if (m.stato.startsWith("wdg")) avvisi.push(`${giorno} c'è ${m.nomi || m.codice} (${m.codice})`);
    if (c.calendario !== "ok") avvisi.push("Calendario non controllato.");
  }

  await Promise.allSettled([
    entroPoco(sincronizzaMatrimonio(db, nuovo.id, base)),
    notificaTitolare({
      oggetto: `🆕 Richiesta dal sito – ${nomi}${r.data ? ` – ${gg(r.data)}` : ""}`,
      titolo: `Nuova richiesta dal sito: ${nomi} (${nuovo.codice})`,
      righe: [["Data", r.data ? gg(r.data) : "da definire"], ["Rito", [r.rito, r.cerimonia, r.ora_rito].filter(Boolean).join(" · ")],
        ["Ricevimento", r.ricevimento], ["Interessi", r.interessi], ["Conosciuto tramite", r.conosciuto],
        ["Telefono", r.telefono1], ["Email", r.email1]],
      testo: [...avvisi, r.note ? `"${r.note}"` : ""].filter(Boolean).join("\n"),
      link: `${base}/admin/matrimoni/${nuovo.id}`, idempotenza: `richiesta-${nuovo.id}`,
    }),
    ricevuta(db, nuovo.id, r, imp.data),
  ]);

  return risposta({ ok: true, id: nuovo.codice }, origine);
}

/** Ricevuta alla coppia col modello "richiesta_ricevuta": se manca il modello o il mittente, non parte nulla. */
async function ricevuta(db: ReturnType<typeof supabaseServizio>, mid: string, r: ReturnType<typeof CampiRichiesta.parse>,
  imp: { marchio: unknown; colori: unknown; firma: string | null } | null) {
  const { data: t } = await db.from("modello_messaggio").select("oggetto, corpo_mail").eq("chiave", "richiesta_ricevuta").maybeSingle();
  const marchio = (imp?.marchio ?? {}) as Record<string, string | undefined>;
  const mittente = marchio.email, titolare = marchio.titolare || marchio.nome || "";
  if (!t?.oggetto || !t.corpo_mail || !mittente) return;
  const destinatari = [...new Set([r.email1, r.email2].map((x) => x.trim().toLowerCase()).filter(Boolean))];
  const valori = { NOMI: `${r.nome1} e ${r.nome2}`, DATA: r.data ? gg(r.data) : "" };
  const corpo = componi(riempi(t.corpo_mail, valori), {}, stileDaColori(imp?.colori as Record<string, string> | null),
    { testo: imp?.firma || marchio.firma || titolare, html: marchio.firma_mail_html || undefined });
  const esito = await inviaMail({
    da: `${titolare} <${mittente}>`, a: destinatari, rispondiA: mittente, oggetto: riempi(t.oggetto, valori),
    html: corpo.html, testo: corpo.testo, idempotenza: `richiesta-ricevuta-${mid}`,
  });
  await db.from("invio").insert({
    matrimonio_id: mid, modello: "richiesta_ricevuta", canale: "mail",
    stato: esito.ok ? "inviato" : "errore", inviato_il: esito.ok ? new Date().toISOString() : null, errore: esito.ok ? null : esito.errore,
  });
}
