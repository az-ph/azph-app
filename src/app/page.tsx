import { redirect } from "next/navigation";
import { supabaseServizio } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/** L'indirizzo principale porta al sito del titolare: l'app vive nei link personali e nell'area admin. */
export default async function Home() {
  const { data } = await supabaseServizio().from("impostazioni").select("marchio").maybeSingle();
  const sito = (data?.marchio as { sito?: string } | null)?.sito;
  if (sito && /^https:\/\//.test(sito)) redirect(sito);
  return <main className="min-h-screen" />;
}
