import { describe, expect, it } from "vitest";
import { applicaFissato, fissaListino } from "./fissato";

const righe = [
  { codice: "W-CIV-1F", prezzo: 120000, prezzo_barrato: 130000, attiva: true },
  { codice: "box", prezzo: 5000, prezzo_barrato: null, attiva: true },
  { codice: "vecchia", prezzo: 1000, prezzo_barrato: null, attiva: false },
];

describe("prezzi fissati", () => {
  it("copia solo le voci attive", () => {
    expect(fissaListino(righe)).toEqual({ "W-CIV-1F": { p: 120000, b: 130000 }, box: { p: 5000, b: null } });
  });
  it("un cambio del listino non tocca il Matrimonio; voci nuove non compaiono", () => {
    const f = fissaListino(righe);
    const oggi = [{ ...righe[0], prezzo: 140000 }, righe[1], { codice: "nuova", prezzo: 2000, prezzo_barrato: null, attiva: true }];
    const r = applicaFissato(oggi, f);
    expect(r.map((x) => [x.codice, x.prezzo])).toEqual([["W-CIV-1F", 120000], ["box", 5000]]);
  });
  it("voce disattivata dopo la copia: resta proposta", () => {
    const f = fissaListino(righe);
    expect(applicaFissato([{ ...righe[1], attiva: false }], f)[0].attiva).toBe(true);
  });
  it("senza copia vale il listino", () => {
    expect(applicaFissato(righe, null)).toBe(righe);
  });
});
