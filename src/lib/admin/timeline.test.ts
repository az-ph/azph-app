import { describe, expect, it } from "vitest";
import { leggiTimeline, scriviTimeline } from "./timeline";

describe("timeline come testo", () => {
  const testo = "13.45 Preparativi | B&B Monzambano\n16:00 Rito civile | Villa\n\n# parcheggio sul retro\n22.30 Balli\n01.00 Fine servizio\nTaglio torta";
  it("legge orari, luoghi, note private e il passaggio dopo mezzanotte", () => {
    const { righe, errori } = leggiTimeline(testo);
    expect(errori).toEqual([]);
    expect(righe.map((r) => [r.giorno, r.ora, r.fase, r.luogo, r.nota_privata])).toEqual([
      [1, "13:45", "Preparativi", "B&B Monzambano", false],
      [1, "16:00", "Rito civile", "Villa", false],
      [1, null, "parcheggio sul retro", null, true],
      [1, "22:30", "Balli", null, false],
      [2, "01:00", "Fine servizio", null, false],
      [2, null, "Taglio torta", null, false],
    ]);
  });
  it("riscrive lo stesso testo", () => {
    expect(scriviTimeline(leggiTimeline(testo).righe)).toBe("13.45 Preparativi | B&B Monzambano\n16.00 Rito civile | Villa\n# parcheggio sul retro\n22.30 Balli\n01.00 Fine servizio\nTaglio torta");
  });
  it("separa la nota privata scritta in coda alla riga", () => {
    const { righe } = leggiTimeline("14.30 Preparativi | Corte Costavecchia # lui forse a Lunetta\n17.00 Aperitivo # sul retro");
    expect(righe.map((r) => [r.ora, r.fase, r.luogo, r.nota_privata])).toEqual([
      ["14:30", "Preparativi", "Corte Costavecchia", false],
      [null, "lui forse a Lunetta", null, true],
      ["17:00", "Aperitivo", null, false],
      [null, "sul retro", null, true],
    ]);
    expect(righe.filter((r) => !r.nota_privata).some((r) => `${r.fase} ${r.luogo}`.includes("#"))).toBe(false);
  });
  it("segnala gli orari sbagliati", () => {
    expect(leggiTimeline("25.00 Festa").errori[0]).toContain("non valido");
  });
});
