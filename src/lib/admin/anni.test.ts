import { describe, expect, it } from "vitest";
import { perAnno } from "./anni";

describe("perAnno", () => {
  it("conta per anno e mese, confermati e preventivi aperti; anni vuoti dopo il primo esclusi", () => {
    const a = perAnno([
      { stato: "wdg_confermato", data_inizio: "2026-06-13", importi: { servizio: 100000, album: 50000, album_genitori: 10000, photo_booth: 35000, memory_box: 0, secondo_operatore: 5000 } },
      { stato: "clo_completed", data_inizio: "2026-06-20", importi: { servizio: 90000 } },
      { stato: "wdg_lightroom", data_inizio: "2026-08-26", importi: {} },
      { stato: "qte_quote", data_inizio: "2026-09-05", importi: { servizio: 120000 } },
      { stato: "clo_lost", data_inizio: "2026-09-05", importi: {} },
      { stato: "wdg_confermato", data_inizio: "2028-05-01", importi: { servizio: 50000 } },
      { stato: "wdg_confermato", data_inizio: null, importi: {} },
    ], 2026);
    expect(a.map((x) => x.anno)).toEqual([2026, 2028]);
    expect(a[0]).toMatchObject({ confermati: 3, preventivi: 1, importi: 290000, mediaServizio: 95000, senzaServizio: 1 });
    expect(a[0].perTipo).toEqual({ servizio: 190000, extra: 35000, secondo_operatore: 5000, album: 60000 });
    expect(a[0].mesi[5]).toEqual({ confermati: 2, preventivi: 0 });
    expect(a[0].mesi[8]).toEqual({ confermati: 0, preventivi: 1 });
  });
});
