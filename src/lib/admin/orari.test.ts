import { describe, expect, it } from "vitest";
import { orariDaTimeline, differenzeOrari } from "./orari";

describe("orari dalla timeline", () => {
  it("inizio, fine e data di fine oltre mezzanotte", () => {
    const r = [{ giorno: 1, ora: "14:30" }, { giorno: 1, ora: null, nota_privata: true }, { giorno: 1, ora: "23:00" }, { giorno: 2, ora: "01:00" }];
    expect(orariDaTimeline(r, "2027-09-25")).toEqual({ ora_inizio: "14:30", ora_fine: "01:00", data_fine: "2027-09-26" });
  });
  it("stesso giorno; un solo orario senza fine; nessun orario", () => {
    expect(orariDaTimeline([{ giorno: 1, ora: "09:15" }, { giorno: 1, ora: "18:30" }], "2027-10-10"))
      .toEqual({ ora_inizio: "09:15", ora_fine: "18:30", data_fine: "2027-10-10" });
    expect(orariDaTimeline([{ giorno: 1, ora: "11:00" }], "2027-10-10")).toEqual({ ora_inizio: "11:00", ora_fine: null, data_fine: "2027-10-10" });
    expect(orariDaTimeline([{ giorno: 1, ora: null }], "2027-10-10")).toBeNull();
    expect(orariDaTimeline([{ giorno: 1, ora: "11:00" }], null)).toBeNull();
  });
  it("differenze, ignorando i secondi", () => {
    expect(differenzeOrari({ ora_inizio: "14:30:00", ora_fine: null, data_fine: null },
      { ora_inizio: "14:30", ora_fine: "01:00", data_fine: "2027-09-26" })).toEqual({ ora_fine: "01:00", data_fine: "2027-09-26" });
    expect(differenzeOrari({ ora_inizio: "14:30:00", ora_fine: "01:00:00", data_fine: "2027-09-26" },
      { ora_inizio: "14:30", ora_fine: "01:00", data_fine: "2027-09-26" })).toBeNull();
  });
});
