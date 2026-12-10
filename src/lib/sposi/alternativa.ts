import type { ConfigRidotta, Preventivo } from "@/lib/listino/motore";
import type { Blocco } from "./componi";

/**
 * Servizio alternativo che gli Sposi possono scegliere nel preventivo (uno solo per volta):
 * - senza preparativi: la formula collegata a quella del preventivo (blocco "servizio-senza-preparativi", campo coppie);
 * - presenza ridotta: la voce del blocco "servizio-ridotto".
 */
export function configAlternativa(blocchi: Pick<Blocco, "chiave" | "codice" | "consente" | "coppie" | "etichetta">[], prev: Preventivo | null): ConfigRidotta | null {
  if (!prev) return null;
  const sp = blocchi.find((b) => b.chiave === "servizio-senza-preparativi");
  const senza = prev.formula ? sp?.coppie?.[prev.formula.trim()] : undefined;
  if (prev.opzioni.proponi_senza_preparativi && senza) {
    return { codice: senza, consente: [], tutte: true, opzione: "proponi_senza_preparativi", etichetta: sp?.etichetta || "senza preparativi", blocco: "servizio-senza-preparativi" };
  }
  const br = blocchi.find((b) => b.chiave === "servizio-ridotto");
  return br?.codice ? { codice: br.codice, consente: br.consente ?? [] } : null;
}
