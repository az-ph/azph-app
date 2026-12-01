import type { SupabaseClient } from "@supabase/supabase-js";

/** Per ilike: i caratteri jolly del nome vanno presi alla lettera. */
const letterale = (t: string) => t.replace(/[%_\\]/g, "\\$&");

/** Id del luogo con lo stesso nome nello stesso comune (maiuscole ignorate), se c'è. Nomi uguali in comuni diversi sono luoghi diversi. */
export async function luogoEsistente(db: SupabaseClient, nome: string, comune: string | null | undefined): Promise<string | null> {
  const c = comune?.trim() ?? "";
  let q = db.from("location").select("id").ilike("nome", letterale(nome.trim()));
  q = c ? q.ilike("comune", letterale(c)) : q.or("comune.is.null,comune.eq.");
  const { data } = await q.limit(1).maybeSingle();
  return data?.id ?? null;
}
