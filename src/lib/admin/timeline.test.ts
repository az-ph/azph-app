import { describe, expect, it } from "vitest";
import { SLOT_ORARI, aEditor, compilaScaletta, daEditor, leggiTimeline, ordinaRighe, scalettaPerFormula, scriviTimeline, type RigaEditor, type Scaletta } from "./timeline";

describe("timeline come testo", () => {
  const testo = "13.45 Preparativi | B&B Monzambano\n16:00 Rito civile | Villa\n\n# parcheggio sul retro\n22.30 Balli\n01.00 Fine servizio\nTaglio torta";
  it("legge orari, luoghi, la nota privata sotto la riga e il passaggio dopo mezzanotte", () => {
    const { righe, errori } = leggiTimeline(testo);
    expect(errori).toEqual([]);
    expect(righe.map((r) => [r.giorno, r.ora, r.fase, r.luogo, r.nota, r.nota_riservata])).toEqual([
      [1, "13:45", "Preparativi", "B&B Monzambano", null, false],
      [1, "16:00", "Rito civile", "Villa", "parcheggio sul retro", true],
      [1, "22:30", "Balli", null, null, false],
      [2, "01:00", "Fine servizio", null, null, false],
      [2, null, "Taglio torta", null, null, false],
    ]);
    expect(righe.some((r) => r.nota_privata)).toBe(false);
  });
  it("riscrive il testo con la nota privata nella riga", () => {
    expect(scriviTimeline(leggiTimeline(testo).righe)).toBe("13.45 Preparativi | B&B Monzambano\n16.00 Rito civile | Villa | # parcheggio sul retro\n22.30 Balli\n01.00 Fine servizio\nTaglio torta");
    const giro = leggiTimeline(scriviTimeline(leggiTimeline(testo).righe)).righe;
    expect(giro[1]).toMatchObject({ nota: "parcheggio sul retro", nota_riservata: true });
  });
  it("il # in coda alla riga rende privata la nota; una nota pubblica con un # diventa privata", () => {
    const { righe } = leggiTimeline("14.30 Preparativi | Corte Costavecchia # lui forse a Lunetta\n17.00 Aperitivo | | in giardino # sul retro");
    expect(righe.map((r) => [r.ora, r.fase, r.luogo, r.nota, r.nota_riservata])).toEqual([
      ["14:30", "Preparativi", "Corte Costavecchia", "lui forse a Lunetta", true],
      ["17:00", "Aperitivo", null, "in giardino · sul retro", true],
    ]);
    expect(righe.some((r) => `${r.fase} ${r.luogo}`.includes("#"))).toBe(false);
  });
  it("una nota privata senza riga sopra è un errore", () => {
    expect(leggiTimeline("# solo nota").errori[0]).toContain("Note private");
  });
  it("segnala gli orari sbagliati", () => {
    expect(leggiTimeline("25.00 Festa").errori[0]).toContain("non valido");
  });
});

describe("timeline a tabella", () => {
  const r = (ora: string, fase: string, extra: Partial<RigaEditor> = {}): RigaEditor => ({ ora, fase, luogo: "", nota: "", privata: false, ...extra });

  it("legge la nota come terzo campo e la riscrive", () => {
    const { righe } = leggiTimeline("16.00 Rito | Chiesa di San Giorgio - Castellucchio MN | ingresso con i testimoni\n17.00 Aperitivo | | in giardino");
    expect(righe.map((x) => [x.fase, x.luogo, x.nota])).toEqual([
      ["Rito", "Chiesa di San Giorgio - Castellucchio MN", "ingresso con i testimoni"],
      ["Aperitivo", null, "in giardino"],
    ]);
    expect(scriviTimeline(righe)).toBe("16.00 Rito | Chiesa di San Giorgio - Castellucchio MN | ingresso con i testimoni\n17.00 Aperitivo |  | in giardino");
  });

  it("ordina le righe con l'orario, lascia ferme quelle senza, la notte va al giorno dopo", () => {
    const righe = [r("16:00", "Rito"), r("", "Scatti"), r("10:00", "Preparativi"), r("01:00", "Fine"), r("22:00", "Torta")];
    expect(ordinaRighe(righe).map((x) => x.fase)).toEqual(["Preparativi", "Scatti", "Rito", "Torta", "Fine"]);
    const db = daEditor(righe);
    expect(db.map((x) => [x.ordine, x.giorno, x.ora, x.fase])).toEqual([
      [1, 1, "10:00", "Preparativi"], [2, 1, null, "Scatti"], [3, 1, "16:00", "Rito"], [4, 1, "22:00", "Torta"], [5, 2, "01:00", "Fine"],
    ]);
  });

  it("scarta le righe vuote; la nota privata resta nella sua riga", () => {
    const db = daEditor([r("", ""), r("17:15", "Aperitivo", { privata: true, nota: "parcheggio sul retro" }), r("18:00", "Cena", { luogo: "Villa", nota: "in giardino" }), r("19:00", "Torta", { privata: true })]);
    expect(db.map((x) => [x.fase, x.luogo, x.nota, x.nota_riservata, x.nota_privata])).toEqual([
      ["Aperitivo", null, "parcheggio sul retro", true, false],
      ["Cena", "Villa", "in giardino", false, false],
      ["Torta", null, null, false, false],
    ]);
    expect(aEditor(db)[0]).toEqual({ ora: "17:15", fase: "Aperitivo", luogo: "", nota: "parcheggio sul retro", privata: true });
    expect(aEditor([{ ora: null, fase: "vecchia nota", luogo: null, nota_privata: true }])[0]).toEqual({ ora: "", fase: "", luogo: "", nota: "vecchia nota", privata: true });
  });

  it("orari a quarti d'ora dalle 6.00", () => {
    expect(SLOT_ORARI[0]).toBe("06:00");
    expect(SLOT_ORARI).toHaveLength(96);
    expect(SLOT_ORARI.at(-1)).toBe("05:45");
  });
});

describe("scalette tipo", () => {
  const scalette: Scaletta[] = [
    { nome: "Religiosa", formule: ["REL"], righe: [{ fase: "Preparativi di {sposo1}", luogo: "{casa1}" }, { fase: "Rito {rito}", luogo: "" }, { fase: "Scatti di complicità di {sposo1} e {sposo2}", luogo: "" }, { fase: "Aperitivo", luogo: "{location}" }] },
    { nome: "Civile o simbolica", formule: ["CIV", "SIM"], righe: [{ fase: "Rito {rito}", luogo: "{location}" }] },
  ];
  it("sceglie la scaletta dalla formula", () => {
    expect(scalettaPerFormula(scalette, "W-REL-1F")).toBe(0);
    expect(scalettaPerFormula(scalette, "N-SIM-1F")).toBe(1);
    expect(scalettaPerFormula(scalette, null)).toBe(0);
  });
  it("compila nomi, case, location e rito", () => {
    const x = { sposo1: "Giorgia", sposo2: "Luca", casa1: "Casa - Via Roma 3, 46014 Castellucchio MN", casa2: "Casa privata", location: "Villa dei Mulini - Volta Mantovana", formula: "W-REL-1F" };
    expect(compilaScaletta(scalette[0], x).map((r) => [r.fase, r.luogo])).toEqual([
      ["Preparativi di Giorgia", "Casa - Via Roma 3, 46014 Castellucchio MN"], ["Rito cristiano", ""],
      ["Scatti di complicità di Giorgia e Luca", ""], ["Aperitivo", "Villa dei Mulini - Volta Mantovana"],
    ]);
    expect(compilaScaletta(scalette[1], { ...x, formula: "N-SIM-1F" })[0].fase).toBe("Rito simbolico");
  });
  it("senza nomi non lascia buchi", () => {
    const x = { sposo1: "", sposo2: "Luca", casa1: "Casa privata", casa2: "Casa privata", location: "", formula: null };
    expect(compilaScaletta(scalette[0], x).map((r) => r.fase)).toEqual(["Preparativi", "Rito", "Scatti di complicità di Luca", "Aperitivo"]);
  });
});
