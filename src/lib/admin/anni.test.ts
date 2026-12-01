import { describe, expect, it } from "vitest";
import { perAnno } from "./anni";

describe("perAnno", () => {
  it("conta per anno e mese, confermati e preventivi aperti; anni vuoti dopo il primo esclusi", () => {
    const a = perAnno([
      { stato: "wdg_confermato", data_inizio: "2026-06-13", importo: 200000 },
      { stato: "clo_completed", data_inizio: "2026-06-20", importo: 100000 },
      { stato: "qte_quote", data_inizio: "2026-09-05", importo: 0 },
      { stato: "clo_lost", data_inizio: "2026-09-05", importo: 0 },
      { stato: "wdg_confermato", data_inizio: "2028-05-01", importo: 50000 },
      { stato: "wdg_confermato", data_inizio: null, importo: 0 },
    ], 2026);
    expect(a.map((x) => x.anno)).toEqual([2026, 2028]);
    expect(a[0]).toMatchObject({ confermati: 2, preventivi: 1, importi: 300000 });
    expect(a[0].mesi[5]).toEqual({ confermati: 2, preventivi: 0 });
    expect(a[0].mesi[8]).toEqual({ confermati: 0, preventivi: 1 });
  });
});
