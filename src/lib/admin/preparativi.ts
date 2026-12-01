import { dividiIndirizzo } from "@/lib/sposi/indirizzo";

/**
 * Timeline: le righe "Preparativi di <Nome>" con luogo generico ("Casa privata - Paese") prendono l'indirizzo
 * dei preparativi dello Sposo/a con quel nome, appena c'è (dalla pagina Sposi o dalla scheda).
 * Si aggiornano anche le righe già scritte così ("Casa - …"), se l'indirizzo cambia. Un luogo scritto a mano resta.
 */
export type RigaPrep = { id: string; fase: string; luogo: string | null };
export type SposoPrep = { nome: string | null; indirizzo_preparativi: string | null };

const GENERICO = /^casa( privata)?\s*-/i;

/** Solo per un indirizzo completo (con CAP): un nome come "Corte Costavecchia" non è una casa. */
export function luogoCasa(indirizzo: string): string | null {
  const i = dividiIndirizzo(indirizzo);
  if (!/^\d{5}$/.test(i.cap) || !i.via) return null;
  return `Casa - ${i.via}, ${[i.cap, i.loc, i.prov].filter(Boolean).join(" ")}`;
}

export function luoghiPreparativi(righe: RigaPrep[], sposi: SposoPrep[]): { id: string; luogo: string }[] {
  const out: { id: string; luogo: string }[] = [];
  for (const r of righe) {
    if (!/^preparativi\b/i.test(r.fase.trim()) || (r.luogo && !GENERICO.test(r.luogo.trim()))) continue;
    const fase = r.fase.toLowerCase();
    const chi = sposi.filter((s) => {
      const nome = s.nome?.trim().split(/\s+/)[0]?.toLowerCase();
      return nome && s.indirizzo_preparativi?.trim() && new RegExp(`\\b${nome.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(fase);
    });
    if (chi.length !== 1) continue;
    const luogo = luogoCasa(chi[0].indirizzo_preparativi!);
    if (luogo && luogo !== r.luogo) out.push({ id: r.id, luogo });
  }
  return out;
}

type Db = import("@supabase/supabase-js").SupabaseClient;

/** Applica i luoghi dei preparativi alla timeline del Matrimonio; restituisce quante righe ha cambiato. */
export async function aggiornaPreparativi(db: Db, mid: string): Promise<number> {
  const [tl, sp] = await Promise.all([
    db.from("timeline").select("id, fase, luogo").eq("matrimonio_id", mid).eq("nota_privata", false),
    db.from("sposo").select("nome, indirizzo_preparativi").eq("matrimonio_id", mid),
  ]);
  if (tl.error || sp.error) return 0;
  const cambi = luoghiPreparativi((tl.data ?? []) as RigaPrep[], (sp.data ?? []) as SposoPrep[]);
  for (const c of cambi) await db.from("timeline").update({ luogo: c.luogo }).eq("id", c.id).eq("matrimonio_id", mid);
  return cambi.length;
}
