import { describe, expect, it } from "vitest";
import { pianoFornitori, pianoOrdine, pianoProfiliSposi } from "./fornitori";
import { profiloInstagram } from "@/lib/importa/foglio";

describe("profiloInstagram", () => {
  it("toglie categoria e @", () => {
    expect(profiloInstagram("Flower @papaveriepaperemn")).toBe("papaveriepaperemn");
    expect(profiloInstagram("@ateliereme")).toBe("ateliereme");
    expect(profiloInstagram("cortevaia")).toBe("cortevaia");
    expect(profiloInstagram("https://www.instagram.com/villacavriani/")).toBe("villacavriani");
    expect(profiloInstagram("")).toBeNull();
    expect(profiloInstagram("Blu Acconciature")).toBeNull();
    expect(profiloInstagram("Groom", true)).toBeNull();
    expect(profiloInstagram("Music @anneesoul e @_mynameismike", true)).toBe("anneesoul");
  });
});

describe("pianoFornitori", () => {
  const app = {
    fornitori: [{ id: "f1", nome: "Atelier Emè", categoria: "Bride Dress", instagram: null }],
    matrimoni: [{ id: "m1", codice_id: "2026-001" }, { id: "m2", codice_id: "2026-002" }],
    conFornitori: new Set(["m2"]),
  };
  const p = pianoFornitori({
    storico: [{ categoria: "Music", nome: "Mike Steven", instagram: "anneesoul" }, { categoria: "Flower", nome: "Papaveri e Papere", instagram: "papaveriepaperemn" }, { categoria: "Bride Dress", nome: "atelier  emè", instagram: null }],
    anagrafica: [{ nome: "Mike Steven", instagram: "_mynameismike" }, { nome: "Atelier Emè", instagram: "ateliereme" }, { nome: "Corte Costavecchia", instagram: null }],
    matrimoni: [
      { codice_id: "2026-001", fornitori: [{ categoria: "Flower", nome: "Papaveri e Papere" }, { categoria: "Flower", nome: "Papaveri e papere" }] },
      { codice_id: "2026-002", fornitori: [{ categoria: "Music", nome: "DJ Ronky" }] },
      { codice_id: "2025-999", fornitori: [{ categoria: "Music", nome: "DJ Ronky" }] },
    ],
    siti: { "atelier emè": "https://www.atelier-eme.com/it/", "Corte Costavecchia": "https://www.costavecchia.it/" },
  }, app);

  it("aggiunge solo i fornitori che mancano (nome senza maiuscole e spazi doppi)", () => {
    expect(p.nuovi.map((f) => f.nome)).toEqual(["Mike Steven", "Papaveri e Papere", "Corte Costavecchia"]);
    expect(p.nuovi[0].instagram).toBe("_mynameismike");
  });
  it("siti verificati: ai nuovi e a chi nell'app non ne ha", () => {
    expect(p.nuovi.find((f) => f.nome === "Corte Costavecchia")?.sito).toBe("https://www.costavecchia.it/");
    expect(p.siti).toEqual([{ id: "f1", nome: "Atelier Emè", sito: "https://www.atelier-eme.com/it/" }]);
  });
  it("completa il profilo Instagram mancante", () => {
    expect(p.instagram).toEqual([{ id: "f1", nome: "Atelier Emè", instagram: "ateliereme" }]);
  });
  it("collega solo i Matrimoni dell'app senza fornitori, senza doppioni", () => {
    expect(p.collegamenti).toEqual([{ matrimonio_id: "m1", codice_id: "2026-001", nome: "Papaveri e Papere", ruolo: "Flower" }]);
  });
});

describe("pianoProfiliSposi", () => {
  it("abbina per nome (anche solo di battesimo) e non sovrascrive", () => {
    const p = pianoProfiliSposi([
      { codice_id: "2026-001", profili_sposi: [{ ruolo: "Bride", nome: "Lucia Calarco", instagram: "luciacalarco" }, { ruolo: "Groom", nome: "Francesco Loprese", instagram: "francesco_0fficial" }] },
      { codice_id: "2026-002", profili_sposi: [{ ruolo: "Bride", nome: "Anna Bianchi", instagram: "anna" }, { ruolo: "Groom", nome: "Marco", instagram: "marco" }] },
    ], {
      matrimoni: [{ id: "m1", codice_id: "2026-001" }, { id: "m2", codice_id: "2026-002" }],
      sposi: [
        { matrimonio_id: "m1", ordine: 1, nome: "Lucia", instagram: null },
        { matrimonio_id: "m1", ordine: 2, nome: "Francesco Loprese", instagram: "gia" },
        { matrimonio_id: "m2", ordine: 1, nome: "Giulia Verdi", instagram: null },
      ],
    });
    expect(p.profili).toEqual([{ matrimonio_id: "m1", codice_id: "2026-001", ordine: 1, instagram: "luciacalarco" }]);
    expect(p.senzaAbbinamento).toEqual(["2026-002 Bride", "2026-002 Groom"]);
  });
});

describe("pianoOrdine", () => {
  it("riordina come nel foglio solo i Matrimoni mai riordinati", () => {
    const o = pianoOrdine([
      { codice_id: "A", fornitori: [{ categoria: "Location", nome: "Villa" }, { categoria: "Flower", nome: "Fiori" }] },
      { codice_id: "B", fornitori: [{ categoria: "Location", nome: "Villa" }, { categoria: "Flower", nome: "Fiori" }] },
    ], {
      matrimoni: [{ id: "a", codice_id: "A" }, { id: "b", codice_id: "B" }],
      collegamenti: [
        { matrimonio_id: "a", fornitore_id: "f", ordine: 0, nome: "fiori" }, { matrimonio_id: "a", fornitore_id: "v", ordine: 0, nome: "Villa" },
        { matrimonio_id: "b", fornitore_id: "f", ordine: 1, nome: "Fiori" }, { matrimonio_id: "b", fornitore_id: "v", ordine: 0, nome: "Villa" },
      ],
    });
    expect(o).toEqual([{ matrimonio_id: "a", fornitore_id: "f", ordine: 2 }, { matrimonio_id: "a", fornitore_id: "v", ordine: 1 }]);
  });
});
