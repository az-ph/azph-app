import { describe, expect, it } from "vitest";
import { configAlternativa } from "./alternativa";

const blocchi = [
  { chiave: "servizio-ridotto", codice: "ridotta", consente: ["album"] },
  { chiave: "servizio-senza-preparativi", coppie: { "W-REL-1F": "N-REL-1F" }, etichetta: "senza preparativi" },
];

describe("servizio alternativo", () => {
  it("senza preparativi quando proposto e la formula ha la coppia", () => {
    const c = configAlternativa(blocchi, { formula: "W-REL-1F", opzioni: { proponi_senza_preparativi: true }, prezziSpeciali: {} });
    expect(c).toMatchObject({ codice: "N-REL-1F", tutte: true, opzione: "proponi_senza_preparativi", blocco: "servizio-senza-preparativi" });
  });
  it("altrimenti la presenza ridotta", () => {
    expect(configAlternativa(blocchi, { formula: "N-REL-1F", opzioni: { proponi_senza_preparativi: true }, prezziSpeciali: {} })?.codice).toBe("ridotta");
    expect(configAlternativa(blocchi, { formula: "W-REL-1F", opzioni: {}, prezziSpeciali: {} })?.codice).toBe("ridotta");
    expect(configAlternativa(blocchi, null)).toBeNull();
  });
});
