import "server-only";
import { supabaseServizio } from "@/lib/supabase/server";

/**
 * Icona del sito (scheda del browser, schermata Home): il logo stretto dell'istanza (impostazioni.marchio)
 * centrato su fondo bianco. Nessun logo nel codice: vale per qualunque istanza.
 */
export async function svgIcona(origine: string): Promise<string> {
  const lato = 512, margine = 28;
  let logo = "";
  try {
    const { data } = await supabaseServizio().from("impostazioni").select("marchio").maybeSingle();
    const u = (data?.marchio as { logo_stretto_url?: string } | null)?.logo_stretto_url;
    if (u) {
      const r = await fetch(new URL(u, origine), { cache: "force-cache" });
      if (r.ok && (r.headers.get("content-type") ?? "").includes("svg")) logo = await r.text();
    }
  } catch { /* senza logo: solo il quadrato bianco con l'iniziale */ }
  const interno = logo
    ? logo.replace(/<\?xml[^>]*>/, "").replace(/<svg\b/, `<svg x="${margine}" y="${margine}" width="${lato - 2 * margine}" height="${lato - 2 * margine}" preserveAspectRatio="xMidYMid meet"`)
    : `<text x="50%" y="58%" text-anchor="middle" font-family="Georgia,serif" font-size="300" fill="#111317">A</text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${lato} ${lato}" width="${lato}" height="${lato}"><rect width="${lato}" height="${lato}" rx="96" fill="#ffffff"/>${interno}</svg>`;
}
